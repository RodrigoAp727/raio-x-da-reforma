import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { HttpError, monthKey, notFound, parse } from '../http';
import { clientScope, currentUser, requireRole } from '../auth/middleware';
import { analyzeClient, loadClientWithEntries, loadParamVersions, type ClientAnalysis } from '../services/analysis';
import { round2 } from '../engine';

export const dashboardRouter = Router();

const DISCLAIMER = 'Estimativas com base nas regras e alíquotas previstas. Não substituem a análise do seu contador.';

async function officeInfo(officeId: string) {
  return prisma.office.findUniqueOrThrow({
    where: { id: officeId },
    select: { name: true, whatsapp: true, primaryColor: true, logoUrl: true },
  });
}

/** Painel do cliente final: sempre o próprio cadastro, vindo do token. */
dashboardRouter.get('/me', requireRole('CLIENT'), async (req, res) => {
  const user = currentUser(req);
  if (!user.clientId) throw new HttpError(403, 'Acesso sem cliente vinculado');
  const client = await loadClientWithEntries({ id: user.clientId, officeId: user.officeId });
  if (!client) throw notFound('Cliente');
  res.json({ ...analyzeClient(client, await loadParamVersions(user.officeId)), office: await officeInfo(user.officeId), disclaimer: DISCLAIMER });
});

/** O mesmo painel visto pelo escritório. */
dashboardRouter.get('/clients/:id', requireRole('ADMIN', 'ACCOUNTANT'), async (req, res) => {
  const user = currentUser(req);
  const allowed = await prisma.client.count({ where: { ...clientScope(user), id: String(req.params.id) } });
  if (!allowed) throw notFound('Cliente');
  const client = await loadClientWithEntries({ id: String(req.params.id), officeId: user.officeId });
  if (!client) throw notFound('Cliente');
  res.json({ ...analyzeClient(client, await loadParamVersions(user.officeId)), office: await officeInfo(user.officeId), disclaimer: DISCLAIMER });
});

const IMPACT_ORDER: Record<ClientAnalysis['impact'], number> = { ALTO: 0, ATENCAO: 1, BAIXO: 2, FAVORAVEL: 3, A_CONFIRMAR: 4, SEM_DADOS: 5 };

/** Painel geral da carteira. */
dashboardRouter.get('/office', requireRole('ADMIN', 'ACCOUNTANT'), async (req, res) => {
  const user = currentUser(req);
  const q = parse(
    z.object({
      month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
      regime: z.enum(['PF', 'MEI', 'SIMPLES', 'PRESUMIDO', 'REAL']).optional(),
      profession: z.string().optional(),
      assignedToId: z.string().optional(),
    }),
    req.query,
  );

  const clients = await prisma.client.findMany({
    where: {
      ...clientScope(user),
      ...(q.regime && { regime: q.regime }),
      ...(q.profession && { profession: q.profession }),
      ...(q.assignedToId && { assignedToId: q.assignedToId }),
    },
    include: { entries: { include: { payers: true }, orderBy: { month: 'desc' }, take: 24 }, assignedTo: { select: { name: true } } },
  });
  const versions = await loadParamVersions(user.officeId);

  const latest = await prisma.monthlyEntry.findFirst({ where: { officeId: user.officeId }, orderBy: { month: 'desc' }, select: { month: true } });
  const month = q.month ?? (latest ? monthKey(latest.month) : monthKey(new Date()));
  const year = month.slice(0, 4);

  const analyses = clients.map((c) => ({ c, a: analyzeClient({ ...c, entries: c.entries.filter((e) => monthKey(e.month) <= month) }, versions) }));

  const impactCounts = { FAVORAVEL: 0, BAIXO: 0, ATENCAO: 0, ALTO: 0, A_CONFIRMAR: 0, SEM_DADOS: 0 };
  let taxMonth = 0, taxYear = 0, legacyYear = 0, revenueMonth = 0, fullReformDifference = 0;
  const pending: { clientId: string; clientName: string; type: string; message: string }[] = [];

  for (const { c, a } of analyses) {
    impactCounts[a.impact]++;
    const rowMonth = a.months.find((m) => m.month === month);
    if (rowMonth) {
      taxMonth += rowMonth.taxPaid;
      revenueMonth += rowMonth.revenue;
    } else {
      pending.push({ clientId: c.id, clientName: c.name, type: 'SEM_LANCAMENTO', message: `Sem lançamento em ${month.slice(5)}/${year}` });
    }
    for (const m of a.months.filter((r) => r.month.startsWith(year) && r.month <= month)) {
      taxYear += m.taxPaid;
      legacyYear += m.taxLegacy;
    }
    if (a.impact !== 'A_CONFIRMAR') fullReformDifference += a.fullReformAnnualDifference;
    for (const alert of a.alerts.filter((x) => ['CONTRATO_SEM_CLAUSULA', 'PF_ACIMA_LIMITE_NANO', 'SIMPLES_B2B_ALTO'].includes(x.code))) {
      pending.push({ clientId: c.id, clientName: c.name, type: alert.code, message: alert.title });
    }
    if (a.impact === 'A_CONFIRMAR') {
      pending.push({ clientId: c.id, clientName: c.name, type: 'SETOR_A_CONFIRMAR', message: 'Setor com regime próprio: confirmar o cálculo' });
    }
  }

  const heatmap = analyses
    .map(({ c, a }) => ({
      id: c.id, name: c.name, regime: c.regime, profession: c.profession, impact: a.impact,
      differencePct: a.fullReformDifferencePct, annualDifference: round2(a.fullReformAnnualDifference),
      priceAdjustmentPct: a.fullReform?.priceAdjustmentPct ?? null, assignedTo: c.assignedTo?.name ?? null,
    }))
    .sort((x, y) => IMPACT_ORDER[x.impact] - IMPACT_ORDER[y.impact] || y.differencePct - x.differencePct);

  const [professions, team] = await Promise.all([
    prisma.client.findMany({ where: { officeId: user.officeId, profession: { not: null } }, distinct: ['profession'], select: { profession: true }, orderBy: { profession: 'asc' } }),
    prisma.user.findMany({ where: { officeId: user.officeId, role: { in: ['ADMIN', 'ACCOUNTANT'] } }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);

  res.json({
    month,
    totals: {
      clients: clients.length,
      withEntry: clients.length - pending.filter((p) => p.type === 'SEM_LANCAMENTO').length,
      revenueMonth: round2(revenueMonth),
      taxMonth: round2(taxMonth),
      taxYear: round2(taxYear),
      legacyYear: round2(legacyYear),
      fullReformAnnualDifference: round2(fullReformDifference),
    },
    impactCounts,
    heatmap,
    ranking: heatmap.filter((h) => h.impact !== 'A_CONFIRMAR' && h.impact !== 'SEM_DADOS').slice(0, 10),
    pending,
    filters: { professions: professions.map((p) => p.profession), team },
    disclaimer: DISCLAIMER,
  });
});
