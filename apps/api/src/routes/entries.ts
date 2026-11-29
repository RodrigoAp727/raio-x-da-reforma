import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { monthKey, monthParam, notFound, parse } from '../http';
import { audit } from '../audit';
import { clientScope, currentUser, requireRole } from '../auth/middleware';

export const entriesRouter = Router({ mergeParams: true });
entriesRouter.use(requireRole('ADMIN', 'ACCOUNTANT'));

const money = z.coerce.number().min(0, 'Valor não pode ser negativo').max(1_000_000_000);

const entryBody = z.object({
  revenue: money,
  pjPurchases: money.default(0),
  therapistTransfers: money.default(0),
  payroll: money.default(0),
  otherExpenses: money.default(0),
  simplesDas: money.default(0),
  payers: z
    .array(
      z.object({
        payerName: z.string().trim().min(1).max(120),
        isPrivate: z.boolean().default(false),
        revenue: money,
        hasTaxRevisionClause: z.boolean().default(false),
      }),
    )
    .max(50)
    .default([]),
});

async function scopedClient(req: Parameters<typeof currentUser>[0]) {
  const client = await prisma.client.findFirst({ where: { ...clientScope(currentUser(req)), id: String(req.params.clientId) } });
  if (!client) throw notFound('Cliente');
  return client;
}

entriesRouter.get('/', async (req, res) => {
  const client = await scopedClient(req);
  const entries = await prisma.monthlyEntry.findMany({
    where: { clientId: client.id, officeId: client.officeId },
    include: { payers: true },
    orderBy: { month: 'desc' },
  });
  res.json(entries.map((e) => ({ ...e, month: monthKey(e.month) })));
});

/** Cria ou substitui o lançamento do mês (PUT idempotente por cliente + mês). */
entriesRouter.put('/:month', async (req, res) => {
  const user = currentUser(req);
  const client = await scopedClient(req);
  const month = monthParam(req);
  const { payers, ...values } = parse(entryBody, req.body);
  const before = await prisma.monthlyEntry.findUnique({ where: { clientId_month: { clientId: client.id, month } }, include: { payers: true } });

  const entry = await prisma.$transaction(async (tx) => {
    const saved = await tx.monthlyEntry.upsert({
      where: { clientId_month: { clientId: client.id, month } },
      update: values,
      create: { ...values, month, clientId: client.id, officeId: client.officeId },
    });
    await tx.payerRevenue.deleteMany({ where: { entryId: saved.id } });
    if (payers.length) await tx.payerRevenue.createMany({ data: payers.map((p) => ({ ...p, entryId: saved.id })) });
    return tx.monthlyEntry.findUniqueOrThrow({ where: { id: saved.id }, include: { payers: true } });
  });
  await audit(user, before ? 'UPDATE' : 'CREATE', 'MonthlyEntry', entry.id, before, entry);
  res.status(before ? 200 : 201).json({ ...entry, month: monthKey(entry.month) });
});

entriesRouter.delete('/:month', async (req, res) => {
  const user = currentUser(req);
  const client = await scopedClient(req);
  const month = monthParam(req);
  const before = await prisma.monthlyEntry.findUnique({ where: { clientId_month: { clientId: client.id, month } } });
  if (!before) throw notFound('Lançamento');
  await prisma.monthlyEntry.delete({ where: { id: before.id } });
  await audit(user, 'DELETE', 'MonthlyEntry', before.id, before, null);
  res.status(204).end();
});
