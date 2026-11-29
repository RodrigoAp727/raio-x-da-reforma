import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import type { AuthUser } from './auth/tokens';

const toJson = (v: unknown): Prisma.InputJsonValue | undefined =>
  v === undefined || v === null ? undefined : (JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue);

/** Registra quem alterou o quê, com o antes e o depois. */
export async function audit(
  user: AuthUser,
  action: string,
  entity: string,
  entityId: string | null,
  before?: unknown,
  after?: unknown,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      officeId: user.officeId,
      userId: user.id,
      action,
      entity,
      entityId,
      before: toJson(before),
      after: toJson(after),
    },
  });
}
