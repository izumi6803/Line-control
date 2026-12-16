import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type Db = PrismaClient | Prisma.TransactionClient;

export async function writeAudit(
  db: Db,
  data: {
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    lineId?: string | null;
    sessionId?: string | null;
    metadata?: Prisma.InputJsonValue;
  },
): Promise<void> {
  await db.auditLog.create({
    data: {
      actorId: data.actorId,
      action: data.action,
      entityType: data.entityType,
      entityId: data.entityId,
      lineId: data.lineId ?? null,
      sessionId: data.sessionId ?? null,
      metadata: data.metadata ?? undefined,
    },
  });
}
