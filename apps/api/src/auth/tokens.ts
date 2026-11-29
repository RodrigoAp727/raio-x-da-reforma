import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { prisma } from '../db';
import { env } from '../env';

export interface AuthUser {
  id: string;
  officeId: string;
  role: Role;
  clientId: string | null;
}

export const hashPassword = (plain: string): Promise<string> => bcrypt.hash(plain, env.bcryptRounds);
export const checkPassword = (plain: string, hash: string): Promise<boolean> => bcrypt.compare(plain, hash);

export function signAccessToken(user: AuthUser): string {
  return jwt.sign(
    { officeId: user.officeId, role: user.role, clientId: user.clientId },
    env.accessSecret,
    { subject: user.id, expiresIn: env.accessTtlSeconds },
  );
}

export function verifyAccessToken(token: string): AuthUser {
  const payload = jwt.verify(token, env.accessSecret) as jwt.JwtPayload;
  return {
    id: String(payload.sub),
    officeId: String(payload.officeId),
    role: payload.role as Role,
    clientId: (payload.clientId as string | null) ?? null,
  };
}

const sha256 = (v: string): string => createHash('sha256').update(v + env.refreshSecret).digest('hex');

/** Refresh token opaco: só o hash fica no banco. */
export async function issueRefreshToken(userId: string): Promise<string> {
  const token = randomBytes(48).toString('base64url');
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + env.refreshTtlDays * 86_400_000),
    },
  });
  return token;
}

/**
 * Troca um refresh token por um novo (rotação). Se um token já revogado for usado
 * de novo, alguém o copiou: revoga todas as sessões do usuário.
 */
export async function rotateRefreshToken(token: string): Promise<{ userId: string; token: string } | null> {
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!stored) return null;
  if (stored.revokedAt) {
    await prisma.refreshToken.updateMany({ where: { userId: stored.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    return null;
  }
  if (stored.expiresAt < new Date()) return null;
  await prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
  return { userId: stored.userId, token: await issueRefreshToken(stored.userId) };
}

export async function revokeRefreshToken(token: string): Promise<void> {
  await prisma.refreshToken.updateMany({ where: { tokenHash: sha256(token), revokedAt: null }, data: { revokedAt: new Date() } });
}
