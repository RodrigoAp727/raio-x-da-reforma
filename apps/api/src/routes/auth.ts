import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../db';
import { env } from '../env';
import { HttpError, parse } from '../http';
import { currentUser, requireAuth } from '../auth/middleware';
import {
  checkPassword,
  issueRefreshToken,
  revokeRefreshToken,
  rotateRefreshToken,
  signAccessToken,
  type AuthUser,
} from '../auth/tokens';

export const authRouter = Router();

const COOKIE = 'raiox_rt';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.loginRateLimit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas tentativas de login. Tente de novo em 15 minutos.' },
});

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'strict',
    path: '/api/auth',
    maxAge: env.refreshTtlDays * 86_400_000,
  });
}

async function sessionPayload(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { office: true, client: { select: { id: true, name: true, isClinic: true } } },
  });
  const auth: AuthUser = { id: user.id, officeId: user.officeId, role: user.role, clientId: user.clientId };
  return {
    accessToken: signAccessToken(auth),
    user: {
      id: user.id, name: user.name, email: user.email, role: user.role,
      client: user.client,
      office: { id: user.office.id, name: user.office.name, whatsapp: user.office.whatsapp, primaryColor: user.office.primaryColor, logoUrl: user.office.logoUrl },
    },
  };
}

authRouter.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = parse(
    z.object({ email: z.string().email('E-mail inválido').toLowerCase(), password: z.string().min(1).max(200) }),
    req.body,
  );
  const user = await prisma.user.findUnique({ where: { email } });
  // Mesma mensagem para e-mail inexistente e senha errada: não revela quem tem conta.
  if (!user || !(await checkPassword(password, user.passwordHash))) {
    throw new HttpError(401, 'E-mail ou senha incorretos');
  }
  setRefreshCookie(res, await issueRefreshToken(user.id));
  res.json(await sessionPayload(user.id));
});

authRouter.post('/refresh', async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (!token) throw new HttpError(401, 'Sessão expirada');
  const rotated = await rotateRefreshToken(token);
  if (!rotated) {
    res.clearCookie(COOKIE, { path: '/api/auth' });
    throw new HttpError(401, 'Sessão expirada');
  }
  setRefreshCookie(res, rotated.token);
  res.json(await sessionPayload(rotated.userId));
});

authRouter.post('/logout', async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (token) await revokeRefreshToken(token);
  res.clearCookie(COOKIE, { path: '/api/auth' });
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const { accessToken: _ignored, ...payload } = await sessionPayload(currentUser(req).id);
  res.json(payload);
});
