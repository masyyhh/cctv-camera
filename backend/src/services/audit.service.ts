import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { prisma } from '../lib/prisma.js';

export interface AuditLogInput {
  actorUserId?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Prisma.InputJsonValue;
  req?: Request;
}

export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  try {
    const ipAddress = input.req
      ? (input.req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
        input.req.ip ||
        null
      : null;
    const userAgent = input.req ? input.req.get('user-agent') ?? null : null;

    await prisma.auditLog.create({
      data: {
        actorUserId: input.actorUserId ?? null,
        actorEmail: input.actorEmail ?? null,
        action: input.action,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        ipAddress,
        userAgent,
        metadata: input.metadata ?? undefined,
      },
    });
  } catch (err) {
    // Audit logging should never crash the request pipeline, but must be logged to stderr
    console.error('Failed to write audit log:', err);
  }
}
