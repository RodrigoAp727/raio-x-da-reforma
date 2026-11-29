import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { prisma } from '../db';
import { hashPassword } from '../auth/tokens';
import { DEMO_PASSWORD, seedDemo } from '../seed-data';

const app = createApp();

let officeA: string;
let foreignClientId: string;
let anaId: string;
let clinicaId: string;
let unassignedId: string;

async function login(email: string, password = DEMO_PASSWORD) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  return { token: res.body.accessToken as string, cookie: res.headers['set-cookie'] as unknown as string[], res };
}
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  await prisma.office.deleteMany();
  officeA = (await seedDemo(prisma, new Date('2026-11-15T12:00:00Z'))).officeId;

  // Um segundo escritório, que o primeiro nunca pode enxergar.
  const officeB = await prisma.office.create({ data: { name: 'Outro Escritório' } });
  await prisma.user.create({
    data: { officeId: officeB.id, name: 'Admin B', email: 'admin@outro.com', role: 'ADMIN', passwordHash: await hashPassword(DEMO_PASSWORD) },
  });
  foreignClientId = (await prisma.client.create({
    data: { officeId: officeB.id, name: 'Cliente do Outro', document: '11222333000181', regime: 'PRESUMIDO' },
  })).id;

  const byName = async (name: string) => (await prisma.client.findFirstOrThrow({ where: { officeId: officeA, name } })).id;
  anaId = await byName('Ana Paula Souza');
  clinicaId = await byName('Clínica Crescer TEA Ltda');
  unassignedId = await byName('Pixel Norte Agência de Marketing Ltda');
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('autenticação', () => {
  it('faz login e devolve o perfil do usuário', async () => {
    const { res } = await login('admin@exemplo.com');
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('ADMIN');
    expect(res.body.user).not.toHaveProperty('passwordHash');
  });

  it('senha errada e e-mail inexistente dão a mesma resposta', async () => {
    const a = await login('admin@exemplo.com', 'errada123');
    const b = await login('ninguem@exemplo.com', 'errada123');
    expect(a.res.status).toBe(401);
    expect(b.res.status).toBe(401);
    expect(a.res.body.error).toBe(b.res.body.error);
  });

  it('valida o corpo do login', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'nao-e-email' });
    expect(res.status).toBe(400);
  });

  it('rotaciona o refresh token e bloqueia o reuso do antigo', async () => {
    const { cookie } = await login('admin@exemplo.com');
    const first = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(first.status).toBe(200);
    const reuse = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(reuse.status).toBe(401);
  });

  it('rotas protegidas exigem token', async () => {
    expect((await request(app).get('/api/clients')).status).toBe(401);
    expect((await request(app).get('/api/clients').set(auth('token-falso'))).status).toBe(401);
  });
});

describe('isolamento: cliente final', () => {
  it('vê só o próprio painel', async () => {
    const { token } = await login('ana@exemplo.com');
    const res = await request(app).get('/api/dashboard/me').set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.client.id).toBe(anaId);
    expect(res.body.months.length).toBe(12);
  });

  it('não acessa a lista de clientes nem o painel de outro cliente', async () => {
    const { token } = await login('ana@exemplo.com');
    expect((await request(app).get('/api/clients').set(auth(token))).status).toBe(403);
    expect((await request(app).get(`/api/dashboard/clients/${clinicaId}`).set(auth(token))).status).toBe(403);
    expect((await request(app).get(`/api/clients/${clinicaId}/entries`).set(auth(token))).status).toBe(403);
    expect((await request(app).get('/api/dashboard/office').set(auth(token))).status).toBe(403);
  });

  it('a clínica vê os próprios convênios e não os dados da psicóloga', async () => {
    const { token } = await login('clinica@exemplo.com');
    const res = await request(app).get('/api/dashboard/me').set(auth(token));
    expect(res.body.client.id).toBe(clinicaId);
    expect(res.body.payers.map((p: { payerName: string }) => p.payerName)).toContain('Convênio Saúde Mais');
    expect(JSON.stringify(res.body)).not.toContain('Ana Paula');
  });
});

describe('isolamento: escritórios e contadores', () => {
  it('o admin não enxerga cliente de outro escritório', async () => {
    const { token } = await login('admin@exemplo.com');
    expect((await request(app).get(`/api/clients/${foreignClientId}`).set(auth(token))).status).toBe(404);
    expect((await request(app).get(`/api/dashboard/clients/${foreignClientId}`).set(auth(token))).status).toBe(404);
    const put = await request(app).put(`/api/clients/${foreignClientId}/entries/2026-11`).set(auth(token)).send({ revenue: 1 });
    expect(put.status).toBe(404);
    const list = await request(app).get('/api/clients').set(auth(token));
    expect(list.body.map((c: { id: string }) => c.id)).not.toContain(foreignClientId);
    expect(list.body).toHaveLength(12);
  });

  it('o admin do outro escritório não vê os clientes deste', async () => {
    const { token } = await login('admin@outro.com');
    const list = await request(app).get('/api/clients').set(auth(token));
    expect(list.body).toHaveLength(1);
    expect((await request(app).get(`/api/clients/${anaId}`).set(auth(token))).status).toBe(404);
  });

  it('o contador vê só os clientes atribuídos a ele', async () => {
    const { token } = await login('contador@exemplo.com');
    const list = await request(app).get('/api/clients').set(auth(token));
    expect(list.body).toHaveLength(5);
    expect((await request(app).get(`/api/clients/${unassignedId}`).set(auth(token))).status).toBe(404);
  });

  it('só o admin edita parâmetros', async () => {
    const contador = await login('contador@exemplo.com');
    const body = { year: 2027, cbsRate: 0.09, ibsRate: 0.001, issFactor: 1, pisCofinsActive: false, validFrom: '2026-01-01' };
    expect((await request(app).post('/api/settings/parameters').set(auth(contador.token)).send(body)).status).toBe(403);

    const admin = await login('admin@exemplo.com');
    expect((await request(app).post('/api/settings/parameters').set(auth(admin.token)).send(body)).status).toBe(201);
    const params = await request(app).get('/api/settings/parameters').set(auth(admin.token));
    expect(params.body.effective.find((p: { year: number }) => p.year === 2027).cbsRate).toBe(0.09);
  });
});

describe('clientes e lançamentos', () => {
  it('recusa CPF/CNPJ inválido e grava auditoria no cadastro válido', async () => {
    const { token } = await login('admin@exemplo.com');
    const bad = await request(app).post('/api/clients').set(auth(token)).send({ name: 'Teste', document: '123.456.789-00', regime: 'PF' });
    expect(bad.status).toBe(400);

    const ok = await request(app).post('/api/clients').set(auth(token))
      .send({ name: 'Nova Psicóloga', document: '529.982.247-25', regime: 'PF', cnae: '8650-0/03' });
    expect(ok.status).toBe(201);
    expect(Number(ok.body.reductionPct)).toBe(60); // sugerida pelo CNAE
    expect(await prisma.auditLog.count({ where: { entity: 'Client', entityId: ok.body.id, action: 'CREATE' } })).toBe(1);
  });

  it('cria e depois substitui o lançamento do mês', async () => {
    const { token } = await login('admin@exemplo.com');
    const path = `/api/clients/${anaId}/entries/2027-01`;
    expect((await request(app).put(path).set(auth(token)).send({ revenue: 6000 })).status).toBe(201);
    const again = await request(app).put(path).set(auth(token)).send({ revenue: 6500, otherExpenses: 500 });
    expect(again.status).toBe(200);
    expect(Number(again.body.revenue)).toBe(6500);
    expect((await request(app).put(path).set(auth(token)).send({ revenue: -1 })).status).toBe(400);
  });

  it('importa planilha CSV e aponta as linhas com erro', async () => {
    const { token } = await login('admin@exemplo.com');
    const csv = [
      'nome;cpf/cnpj;regime;cnae;faturamento;compras;b2b;reducao',
      'Clínica Sorriso Ltda;12.ABC.345/01DE-35;Presumido;8630-5/04;"45.000,00";3000;20;',
      'Dr. Paulo Advogado;111.444.777-35;Pessoa Física;6911-7/01;9000;0;50;30',
      'Linha Ruim;000;Simples;;1000;0;0;',
    ].join('\n');
    const res = await request(app).post('/api/clients/import').set(auth(token)).attach('file', Buffer.from(csv), 'clientes.csv');
    expect(res.status).toBe(201);
    expect(res.body.created).toBe(2);
    expect(res.body.errors).toHaveLength(1);
    expect(res.body.errors[0].line).toBe(4);
  });

  it('o painel do escritório soma só a carteira dele e lista pendências', async () => {
    const { token } = await login('admin@exemplo.com');
    const res = await request(app).get('/api/dashboard/office?month=2026-11').set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.heatmap.map((h: { id: string }) => h.id)).not.toContain(foreignClientId);
    expect(res.body.impactCounts.A_CONFIRMAR).toBe(1); // a cooperativa
    expect(res.body.pending.some((p: { type: string; clientName: string }) => p.type === 'SEM_LANCAMENTO' && p.clientName === 'Bruno Henrique Lima')).toBe(true);
    expect(res.body.pending.some((p: { type: string }) => p.type === 'CONTRATO_SEM_CLAUSULA')).toBe(true);
  });
});
