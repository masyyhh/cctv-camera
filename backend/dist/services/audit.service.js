import { prisma } from '../lib/prisma.js';
export async function recordAuditLog(input) {
    try {
        const ipAddress = input.req
            ? input.req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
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
    }
    catch (err) {
        // Audit logging should never crash the request pipeline, but must be logged to stderr
        console.error('Failed to write audit log:', err);
    }
}
//# sourceMappingURL=audit.service.js.map