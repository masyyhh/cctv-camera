import { ForbiddenError, UnauthorizedError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { recordAuditLog } from '../services/audit.service.js';
import { verifyEntraAccessToken } from '../services/entraAuth.service.js';
export function createAuthMiddleware(tokenVerifier = verifyEntraAccessToken) {
    return async function authenticate(req, _res, next) {
        try {
            const authHeader = req.headers.authorization;
            if (!authHeader || !authHeader.startsWith('Bearer ')) {
                throw new UnauthorizedError('Missing Bearer authorization header');
            }
            const token = authHeader.slice('Bearer '.length).trim();
            if (!token) {
                throw new UnauthorizedError('Empty Bearer token');
            }
            const claims = await tokenVerifier(token);
            let user = await prisma.user.findFirst({
                where: {
                    OR: [{ entraObjectId: claims.oid }, { email: claims.email }],
                },
            });
            if (!user) {
                await recordAuditLog({
                    actorEmail: claims.email,
                    action: 'UNREGISTERED_LOGIN_ATTEMPT',
                    metadata: { oid: claims.oid, tid: claims.tid },
                    req,
                });
                throw new ForbiddenError('Your Microsoft account is not registered in this application. Contact an administrator.', 'USER_NOT_REGISTERED');
            }
            if (!user.isActive) {
                await recordAuditLog({
                    actorUserId: user.id,
                    actorEmail: user.email,
                    action: 'DEACTIVATED_USER_ACCESS_ATTEMPT',
                    req,
                });
                throw new ForbiddenError('Your account has been deactivated. Contact an administrator.', 'USER_INACTIVE');
            }
            // Bind entraObjectId on first sign-in or update lastLoginAt
            const needsOidLink = !user.entraObjectId;
            const shouldUpdateLogin = needsOidLink ||
                !user.lastLoginAt ||
                Date.now() - user.lastLoginAt.getTime() > 5 * 60 * 1000;
            if (shouldUpdateLogin) {
                user = await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        ...(needsOidLink ? { entraObjectId: claims.oid } : {}),
                        lastLoginAt: new Date(),
                    },
                });
            }
            req.user = user;
            next();
        }
        catch (err) {
            next(err);
        }
    };
}
export function requireRole(...roles) {
    return (req, _res, next) => {
        if (!req.user) {
            next(new UnauthorizedError());
            return;
        }
        if (!roles.includes(req.user.role)) {
            void recordAuditLog({
                actorUserId: req.user.id,
                actorEmail: req.user.email,
                action: 'UNAUTHORIZED_ADMIN_ACCESS_ATTEMPT',
                metadata: { path: req.originalUrl, method: req.method, role: req.user.role },
                req,
            });
            next(new ForbiddenError('Administrator privileges required', 'INSUFFICIENT_ROLE'));
            return;
        }
        next();
    };
}
export async function assertUserCanAccessProperty(user, propertyId, req) {
    if (user.role === 'ADMIN') {
        return;
    }
    const permission = await prisma.userPropertyPermission.findUnique({
        where: {
            userId_propertyId: {
                userId: user.id,
                propertyId,
            },
        },
    });
    if (!permission) {
        await recordAuditLog({
            actorUserId: user.id,
            actorEmail: user.email,
            action: 'UNAUTHORIZED_PROPERTY_ACCESS_ATTEMPT',
            targetType: 'Property',
            targetId: propertyId,
            req,
        });
        throw new ForbiddenError('You do not have permission to access this property');
    }
}
//# sourceMappingURL=auth.js.map