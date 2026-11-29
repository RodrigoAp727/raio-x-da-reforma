import type { NextFunction, Request, Response } from 'express';
import type { Prisma, Role } from '@prisma/client';
import { HttpError } from '../http';
import { verifyAccessToken, type AuthUser } from './tokens';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw new HttpError(401, 'Faça login para continuar');
  try {
    req.user = verifyAccessToken(token);
  } catch {
    throw new HttpError(401, 'Sessão expirada');
  }
  next();
}

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) throw new HttpError(403, 'Acesso não permitido');
    next();
  };

export const currentUser = (req: Request): AuthUser => {
  if (!req.user) throw new HttpError(401, 'Faça login para continuar');
  return req.user;
};

/**
 * Filtro de clientes que o usuário pode ver. É a regra central do multi-tenant:
 * sempre o officeId do token; o contador vê só os clientes atribuídos a ele;
 * o cliente final vê só o próprio cadastro.
 */
export function clientScope(user: AuthUser): Prisma.ClientWhereInput {
  const base: Prisma.ClientWhereInput = { officeId: user.officeId };
  if (user.role === 'CLIENT') return { ...base, id: user.clientId ?? '__nenhum__' };
  if (user.role === 'ACCOUNTANT') return { ...base, assignedToId: user.id };
  return base;
}
