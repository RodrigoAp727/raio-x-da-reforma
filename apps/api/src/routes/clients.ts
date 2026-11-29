import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../db';
import { HttpError, notFound, parse } from '../http';
import { audit } from '../audit';
import { clientScope, currentUser, requireRole } from '../auth/middleware';
import { hashPassword } from '../auth/tokens';
import { documentKind, onlyDocumentChars, suggestReduction, suggestSector } from '../engine';
import { parseClientSheet } from '../services/import';

export const clientsRouter = Router();
clientsRouter.use(requireRole('ADMIN', 'ACCOUNTANT'));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

const REGIME = z.enum(['PF', 'MEI', 'SIMPLES', 'PRESUMIDO', 'REAL']);
const SECTOR = z.enum(['SERVICOS', 'FINANCEIRO', 'IMOBILIARIO', 'OPERADORA_SAUDE', 'COOPERATIVA', 'TRANSPORTE', 'COMERCIO_INDUSTRIA']);
const pctField = z.coerce.number().min(0).max(100);

const clientBody = z.object({
  name: z.string().trim().min(2, 'Informe o nome').max(160),
  document: z.string().transform(onlyDocumentChars).refine((d) => documentKind(d) !== null, 'CPF ou CNPJ inválido'),
  regime: REGIME,
  cnae: z.string().trim().max(12).optional().nullable(),
  profession: z.string().trim().max(80).optional().nullable(),
  sector: SECTOR.optional(),
  reductionPct: pctField.optional(),
  issRate: z.coerce.number().min(0).max(5).optional(),
  b2bSharePct: pctField.optional(),
  isClinic: z.boolean().optional(),
  assignedToId: z.string().optional().nullable(),
});

/** Garante que o contador responsável é do mesmo escritório. */
async function checkAssignee(officeId: string, assignedToId?: string | null): Promise<void> {
  if (!assignedToId) return;
  const ok = await prisma.user.count({ where: { id: assignedToId, officeId, role: { in: ['ADMIN', 'ACCOUNTANT'] } } });
  if (!ok) throw new HttpError(400, 'Contador responsável inválido');
}

clientsRouter.get('/', async (req, res) => {
  const user = currentUser(req);
  const q = parse(
    z.object({ regime: REGIME.optional(), profession: z.string().optional(), assignedToId: z.string().optional(), search: z.string().optional() }),
    req.query,
  );
  const clients = await prisma.client.findMany({
    where: {
      ...clientScope(user),
      ...(q.regime && { regime: q.regime }),
      ...(q.profession && { profession: q.profession }),
      ...(q.assignedToId && { assignedToId: q.assignedToId }),
      ...(q.search && { name: { contains: q.search, mode: 'insensitive' as const } }),
    },
    include: { assignedTo: { select: { id: true, name: true } }, login: { select: { email: true } }, _count: { select: { entries: true } } },
    orderBy: { name: 'asc' },
  });
  res.json(clients);
});

clientsRouter.get('/suggest', (req, res) => {
  const cnae = String(req.query.cnae ?? '');
  res.json({ reductionPct: suggestReduction(cnae), sector: suggestSector(cnae) });
});

clientsRouter.post('/', async (req, res) => {
  const user = currentUser(req);
  const body = parse(clientBody, req.body);
  await checkAssignee(user.officeId, body.assignedToId);
  const client = await prisma.client.create({
    data: {
      ...body,
      officeId: user.officeId,
      sector: body.sector ?? suggestSector(body.cnae),
      reductionPct: body.reductionPct ?? suggestReduction(body.cnae),
      // Contador que cadastra fica responsável, para continuar enxergando o cliente.
      assignedToId: body.assignedToId ?? (user.role === 'ACCOUNTANT' ? user.id : null),
    },
  });
  await audit(user, 'CREATE', 'Client', client.id, null, client);
  res.status(201).json(client);
});

clientsRouter.post('/import', upload.single('file'), async (req, res) => {
  const user = currentUser(req);
  if (!req.file) throw new HttpError(400, 'Envie um arquivo .xlsx ou .csv no campo "file"');
  if (!/\.(xlsx|csv)$/i.test(req.file.originalname)) throw new HttpError(400, 'Formato aceito: .xlsx ou .csv');
  const dryRun = req.query.dryRun === 'true';
  const parsed = await parseClientSheet(req.file.buffer, req.file.originalname);

  const existing = new Set(
    (await prisma.client.findMany({ where: { officeId: user.officeId }, select: { document: true } })).map((c) => c.document),
  );
  const toCreate = parsed.valid.filter((r) => {
    if (existing.has(r.document)) {
      parsed.errors.push({ line: 0, message: `${r.name}: CPF/CNPJ já cadastrado` });
      return false;
    }
    existing.add(r.document);
    return true;
  });

  if (!dryRun && toCreate.length) {
    const month = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
    await prisma.$transaction(async (tx) => {
      for (const r of toCreate) {
        const client = await tx.client.create({
          data: {
            officeId: user.officeId, name: r.name, document: r.document, regime: r.regime, cnae: r.cnae,
            sector: r.sector, reductionPct: r.reductionPct, b2bSharePct: r.b2bSharePct,
            assignedToId: user.role === 'ACCOUNTANT' ? user.id : null,
          },
        });
        // O faturamento e as compras da planilha viram o lançamento do mês atual.
        await tx.monthlyEntry.create({
          data: { officeId: user.officeId, clientId: client.id, month, revenue: r.monthlyRevenue, pjPurchases: r.monthlyPurchases },
        });
      }
    });
    await audit(user, 'IMPORT', 'Client', null, null, { count: toCreate.length, file: req.file.originalname });
  }
  res.status(dryRun ? 200 : 201).json({ created: dryRun ? 0 : toCreate.length, ready: toCreate.length, errors: parsed.errors, preview: toCreate.slice(0, 50) });
});

async function findScoped(req: Parameters<typeof currentUser>[0], id: string) {
  const client = await prisma.client.findFirst({ where: { ...clientScope(currentUser(req)), id } });
  if (!client) throw notFound('Cliente');
  return client;
}

clientsRouter.get('/:id', async (req, res) => {
  const client = await findScoped(req, String(req.params.id));
  const login = await prisma.user.findFirst({ where: { clientId: client.id }, select: { email: true } });
  res.json({ ...client, loginEmail: login?.email ?? null });
});

clientsRouter.patch('/:id', async (req, res) => {
  const user = currentUser(req);
  const before = await findScoped(req, String(req.params.id));
  const body = parse(clientBody.partial(), req.body);
  await checkAssignee(user.officeId, body.assignedToId);
  const client = await prisma.client.update({ where: { id: before.id }, data: body });
  await audit(user, 'UPDATE', 'Client', client.id, before, client);
  res.json(client);
});

clientsRouter.delete('/:id', requireRole('ADMIN'), async (req, res) => {
  const user = currentUser(req);
  const before = await findScoped(req, String(req.params.id));
  await prisma.client.delete({ where: { id: before.id } });
  await audit(user, 'DELETE', 'Client', before.id, before, null);
  res.status(204).end();
});

/** Cria ou troca o acesso do cliente final ao app. */
clientsRouter.put('/:id/login', async (req, res) => {
  const user = currentUser(req);
  const client = await findScoped(req, String(req.params.id));
  const body = parse(
    z.object({
      email: z.string().email('E-mail inválido').toLowerCase(),
      password: z.string().min(8, 'A senha precisa de pelo menos 8 caracteres').max(200),
    }),
    req.body,
  );
  const existing = await prisma.user.findUnique({ where: { email: body.email } });
  if (existing && existing.clientId !== client.id) throw new HttpError(409, 'E-mail já usado por outro acesso');
  const passwordHash = await hashPassword(body.password);
  const login = await prisma.user.upsert({
    where: { clientId: client.id },
    update: { email: body.email, passwordHash },
    create: { officeId: user.officeId, name: client.name, email: body.email, passwordHash, role: 'CLIENT', clientId: client.id },
  });
  await audit(user, 'UPSERT_LOGIN', 'Client', client.id, null, { email: login.email });
  res.json({ email: login.email });
});
