import type { PrismaClient, Regime, Sector } from '@prisma/client';
import { hashPassword } from './auth/tokens';
import { DEFAULT_SCHEDULE, dv11Cpf, round2 } from './seed-helpers';

export const DEMO_PASSWORD = 'Senha@123';

interface DemoClient {
  name: string;
  doc: string;
  regime: Regime;
  cnae: string;
  profession: string;
  sector?: Sector;
  reductionPct: number;
  issRate: number;
  b2bSharePct: number;
  isClinic?: boolean;
  accountant?: boolean;
  login?: string;
  skipLastMonth?: boolean;
  base: { revenue: number; pjPurchases?: number; therapistTransfers?: number; payroll?: number; otherExpenses?: number; dasPct?: number; dasFixed?: number };
  payers?: { payerName: string; share: number; isPrivate?: boolean; hasTaxRevisionClause?: boolean }[];
}

/** CPF e CNPJ fictícios, mas com dígito verificador válido. */
const cpf = (base9: string): string => dv11Cpf(base9);
const cnpj = (base8: string): string => {
  const base = `${base8}0001`;
  const dv = (s: string): number => {
    let sum = 0;
    let w = 2;
    for (let i = s.length - 1; i >= 0; i--) {
      sum += Number(s[i]) * w;
      w = w === 9 ? 2 : w + 1;
    }
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = dv(base);
  return `${base}${d1}${dv(base + d1)}`;
};

const CLIENTS: DemoClient[] = [
  {
    name: 'Ana Paula Souza', doc: cpf('123456781'), regime: 'PF', cnae: '8650-0/03', profession: 'Psicologia',
    reductionPct: 60, issRate: 2, b2bSharePct: 0, accountant: true, login: 'ana@exemplo.com',
    base: { revenue: 5_800, otherExpenses: 650 },
  },
  {
    name: 'Bruno Henrique Lima', doc: cpf('987654320'), regime: 'PF', cnae: '8650-0/03', profession: 'Psicologia',
    reductionPct: 60, issRate: 2, b2bSharePct: 0, accountant: true, skipLastMonth: true,
    base: { revenue: 3_000, otherExpenses: 300 },
  },
  {
    name: 'Carla Mendes Psicologia Ltda', doc: cnpj('41239876'), regime: 'SIMPLES', cnae: '8650-0/03', profession: 'Psicologia',
    reductionPct: 60, issRate: 2, b2bSharePct: 10, accountant: true,
    base: { revenue: 18_000, otherExpenses: 2_200, payroll: 2_800, dasPct: 0.06 },
  },
  {
    name: 'Clínica Crescer TEA Ltda', doc: cnpj('38211450'), regime: 'PRESUMIDO', cnae: '8650-0/99', profession: 'Clínica TEA',
    reductionPct: 60, issRate: 3, b2bSharePct: 70, isClinic: true, login: 'clinica@exemplo.com',
    // Equipe quase toda CLT: folha não gera crédito, então a reforma pesa mais.
    base: { revenue: 220_000, pjPurchases: 18_000, therapistTransfers: 20_000, payroll: 95_000, otherExpenses: 15_000 },
    payers: [
      { payerName: 'Convênio Saúde Mais', share: 0.41 },
      { payerName: 'Plano Vida Integral', share: 0.27, hasTaxRevisionClause: true },
      { payerName: 'Particular', share: 0.32, isPrivate: true },
    ],
  },
  {
    name: 'Espectro Azul Centro Terapêutico Ltda', doc: cnpj('29874561'), regime: 'REAL', cnae: '8650-0/99', profession: 'Clínica TEA',
    reductionPct: 60, issRate: 3, b2bSharePct: 78, isClinic: true,
    base: { revenue: 410_000, pjPurchases: 40_000, therapistTransfers: 120_000, payroll: 110_000, otherExpenses: 30_000 },
    payers: [
      { payerName: 'Convênio Saúde Mais', share: 0.49 },
      { payerName: 'Cooperativa Médica Regional', share: 0.29 },
      { payerName: 'Particular', share: 0.22, isPrivate: true },
    ],
  },
  {
    name: 'Instituto Passo a Passo TEA', doc: cnpj('47120339'), regime: 'SIMPLES', cnae: '8650-0/99', profession: 'Clínica TEA',
    reductionPct: 60, issRate: 3, b2bSharePct: 63, isClinic: true,
    base: { revenue: 95_000, pjPurchases: 6_000, therapistTransfers: 28_000, payroll: 22_000, otherExpenses: 7_000, dasPct: 0.09 },
    payers: [
      { payerName: 'Plano Vida Integral', share: 0.63, hasTaxRevisionClause: true },
      { payerName: 'Particular', share: 0.37, isPrivate: true },
    ],
  },
  {
    name: 'Silva & Rocha Advogados Associados', doc: cnpj('33456712'), regime: 'PRESUMIDO', cnae: '6911-7/01', profession: 'Advocacia',
    reductionPct: 30, issRate: 2, b2bSharePct: 80,
    base: { revenue: 85_000, pjPurchases: 6_000, payroll: 20_000, otherExpenses: 8_000 },
  },
  {
    name: 'Fernanda Alves Sociedade Individual de Advocacia', doc: cnpj('50678123'), regime: 'SIMPLES', cnae: '6911-7/01', profession: 'Advocacia',
    reductionPct: 30, issRate: 2, b2bSharePct: 60,
    base: { revenue: 22_000, otherExpenses: 3_000, dasPct: 0.045 },
  },
  {
    name: 'Pixel Norte Agência de Marketing Ltda', doc: cnpj('36987412'), regime: 'PRESUMIDO', cnae: '7311-4/00', profession: 'Marketing',
    reductionPct: 0, issRate: 5, b2bSharePct: 100,
    base: { revenue: 120_000, pjPurchases: 25_000, payroll: 35_000, otherExpenses: 12_000 },
  },
  {
    name: 'João Pereira Design', doc: cnpj('52314987'), regime: 'MEI', cnae: '7410-2/02', profession: 'Design',
    reductionPct: 0, issRate: 5, b2bSharePct: 40, accountant: true,
    base: { revenue: 6_000, otherExpenses: 400, dasFixed: 80.9 },
  },
  {
    name: 'Fono Fala Bem Ltda', doc: cnpj('44871236'), regime: 'PRESUMIDO', cnae: '8650-0/06', profession: 'Fonoaudiologia',
    reductionPct: 60, issRate: 3, b2bSharePct: 30, accountant: true,
    base: { revenue: 48_000, pjPurchases: 3_000, payroll: 12_000, otherExpenses: 5_000 },
  },
  {
    name: 'Cooperativa de Terapeutas Unidos', doc: cnpj('31245678'), regime: 'PRESUMIDO', cnae: '8650-0/99', profession: 'Cooperativa',
    sector: 'COOPERATIVA', reductionPct: 60, issRate: 3, b2bSharePct: 90,
    base: { revenue: 160_000, therapistTransfers: 110_000, payroll: 15_000, otherExpenses: 9_000 },
  },
];

// Sazonalidade de consultórios: férias em janeiro e julho, dezembro mais fraco.
const SEASON = [0.86, 0.92, 1.0, 1.0, 1.02, 0.98, 0.93, 1.03, 1.03, 1.05, 1.04, 0.9];

/** Gerador determinístico, para o seed sair sempre igual. */
function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 2 ** 32;
    return s / 2 ** 32;
  };
}

export async function seedDemo(prisma: PrismaClient, today = new Date()): Promise<{ officeId: string }> {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const office = await prisma.office.create({
    data: { name: 'Contabilidade Exemplo', whatsapp: '11999990000', primaryColor: '#0f766e' },
  });
  const admin = await prisma.user.create({
    data: { officeId: office.id, name: 'Marina Costa', email: 'admin@exemplo.com', passwordHash, role: 'ADMIN' },
  });
  const accountant = await prisma.user.create({
    data: { officeId: office.id, name: 'Rafael Nogueira', email: 'contador@exemplo.com', passwordHash, role: 'ACCOUNTANT' },
  });

  await prisma.taxParameter.createMany({
    data: DEFAULT_SCHEDULE.map((p) => ({
      ...p,
      officeId: office.id,
      validFrom: new Date('2025-01-01T00:00:00Z'),
      note: 'Estimativa inicial: alíquota de referência de 26,5% (CBS 8,8% + IBS 17,7%)',
      createdById: admin.id,
    })),
  });

  // Meses de janeiro do ano passado até o mês atual.
  const last = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const months: Date[] = [];
  for (let d = new Date(Date.UTC(last.getUTCFullYear() - 1, 0, 1)); d <= last; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
    months.push(d);
  }

  const random = rng(42);
  for (const c of CLIENTS) {
    const client = await prisma.client.create({
      data: {
        officeId: office.id, name: c.name, document: c.doc, regime: c.regime, cnae: c.cnae, profession: c.profession,
        sector: c.sector ?? 'SERVICOS', reductionPct: c.reductionPct, issRate: c.issRate, b2bSharePct: c.b2bSharePct,
        isClinic: c.isClinic ?? false, assignedToId: c.accountant ? accountant.id : admin.id,
      },
    });
    if (c.login) {
      await prisma.user.create({
        data: { officeId: office.id, name: c.name, email: c.login, passwordHash, role: 'CLIENT', clientId: client.id },
      });
    }
    for (const [i, month] of months.entries()) {
      if (c.skipLastMonth && i === months.length - 1) continue;
      const growth = month.getUTCFullYear() === last.getUTCFullYear() ? 1.06 : 1;
      const factor = SEASON[month.getUTCMonth()] * growth * (0.97 + random() * 0.06);
      const scale = (v = 0): number => round2(v * factor);
      const revenue = scale(c.base.revenue);
      const entry = await prisma.monthlyEntry.create({
        data: {
          officeId: office.id, clientId: client.id, month, revenue,
          pjPurchases: scale(c.base.pjPurchases), therapistTransfers: scale(c.base.therapistTransfers),
          payroll: round2((c.base.payroll ?? 0) * growth), otherExpenses: scale(c.base.otherExpenses),
          simplesDas: c.base.dasFixed ?? round2(revenue * (c.base.dasPct ?? 0)),
        },
      });
      if (c.payers) {
        await prisma.payerRevenue.createMany({
          data: c.payers.map((p) => ({
            entryId: entry.id, payerName: p.payerName, isPrivate: p.isPrivate ?? false,
            revenue: round2(revenue * p.share), hasTaxRevisionClause: p.hasTaxRevisionClause ?? false,
          })),
        });
      }
    }
  }
  return { officeId: office.id };
}
