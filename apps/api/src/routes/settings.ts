import { Router } from 'express';
import { z } from 'zod';
import { num, prisma } from '../db';
import { HttpError, parse } from '../http';
import { audit } from '../audit';
import { currentUser, requireRole } from '../auth/middleware';
import { hashPassword } from '../auth/tokens';
import { resolveParams } from '../engine';
import { loadParamVersions, TRANSITION_YEARS } from '../services/analysis';

export const settingsRouter = Router();

/** Parâmetros: histórico completo e o valor vigente de cada ano. */
settingsRouter.get('/parameters', requireRole('ADMIN', 'ACCOUNTANT'), async (req, res) => {
  const user = currentUser(req);
  const [history, versions] = await Promise.all([
    prisma.taxParameter.findMany({ where: { officeId: user.officeId }, orderBy: [{ year: 'asc' }, { validFrom: 'desc' }] }),
    loadParamVersions(user.officeId),
  ]);
  res.json({
    effective: TRANSITION_YEARS.map((year) => resolveParams(versions, year)),
    history: history.map((h) => ({
      ...h, cbsRate: num(h.cbsRate), ibsRate: num(h.ibsRate), issFactor: num(h.issFactor), validFrom: h.validFrom.toISOString().slice(0, 10),
    })),
  });
});

const rate = z.coerce.number().min(0).max(0.5);

/** Nova versão de parâmetros: nunca sobrescreve, só acrescenta com data de vigência. */
settingsRouter.post('/parameters', requireRole('ADMIN'), async (req, res) => {
  const user = currentUser(req);
  const body = parse(
    z.object({
      year: z.coerce.number().int().min(2026).max(2040),
      cbsRate: rate,
      ibsRate: rate,
      issFactor: z.coerce.number().min(0).max(1),
      pisCofinsActive: z.boolean(),
      testYear: z.boolean().default(false),
      validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data no formato AAAA-MM-DD'),
      note: z.string().max(300).optional(),
    }),
    req.body,
  );
  const created = await prisma.taxParameter.create({
    data: { ...body, validFrom: new Date(`${body.validFrom}T00:00:00Z`), officeId: user.officeId, createdById: user.id },
  });
  await audit(user, 'CREATE', 'TaxParameter', created.id, null, created);
  res.status(201).json(created);
});

settingsRouter.get('/office', requireRole('ADMIN', 'ACCOUNTANT'), async (req, res) => {
  const office = await prisma.office.findUniqueOrThrow({ where: { id: currentUser(req).officeId } });
  res.json(office);
});

settingsRouter.patch('/office', requireRole('ADMIN'), async (req, res) => {
  const user = currentUser(req);
  const body = parse(
    z.object({
      name: z.string().trim().min(2).max(120).optional(),
      whatsapp: z.string().regex(/^\d{10,13}$/, 'WhatsApp só com números, com DDD (ex.: 11999998888)').nullable().optional(),
      primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor em hexadecimal, ex.: #0f766e').optional(),
    }),
    req.body,
  );
  const before = await prisma.office.findUniqueOrThrow({ where: { id: user.officeId } });
  const office = await prisma.office.update({ where: { id: user.officeId }, data: body });
  await audit(user, 'UPDATE', 'Office', office.id, before, office);
  res.json(office);
});

settingsRouter.get('/team', requireRole('ADMIN'), async (req, res) => {
  const team = await prisma.user.findMany({
    where: { officeId: currentUser(req).officeId, role: { in: ['ADMIN', 'ACCOUNTANT'] } },
    select: { id: true, name: true, email: true, role: true, _count: { select: { assigned: true } } },
    orderBy: { name: 'asc' },
  });
  res.json(team);
});

/** Convida alguém da equipe com uma senha provisória. */
settingsRouter.post('/team', requireRole('ADMIN'), async (req, res) => {
  const user = currentUser(req);
  const body = parse(
    z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().email().toLowerCase(),
      role: z.enum(['ADMIN', 'ACCOUNTANT']),
      password: z.string().min(8, 'Senha provisória com pelo menos 8 caracteres').max(200),
    }),
    req.body,
  );
  if (await prisma.user.findUnique({ where: { email: body.email } })) throw new HttpError(409, 'E-mail já cadastrado');
  const created = await prisma.user.create({
    data: { officeId: user.officeId, name: body.name, email: body.email, role: body.role, passwordHash: await hashPassword(body.password) },
    select: { id: true, name: true, email: true, role: true },
  });
  await audit(user, 'CREATE', 'User', created.id, null, created);
  res.status(201).json(created);
});

settingsRouter.get('/audit', requireRole('ADMIN'), async (req, res) => {
  const logs = await prisma.auditLog.findMany({
    where: { officeId: currentUser(req).officeId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.json(logs);
});
