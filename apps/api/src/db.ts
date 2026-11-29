import { PrismaClient, type Prisma } from '@prisma/client';

export const prisma = new PrismaClient();

/** Decimal do Prisma → number (os valores são em reais, com 2 casas). */
export const num = (d: Prisma.Decimal | number | null | undefined): number => (d == null ? 0 : Number(d));
