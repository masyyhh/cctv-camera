import type { NextFunction, Request, Response } from 'express';
import type { User, UserRole } from '@prisma/client';
import { ForbiddenError, UnauthorizedError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { recordAuditLog } from '../services/audit.service.js';
import { verifyEntraAccessToken, type TokenVerifier } from '../services/entraAuth.service.js';

declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

export function createAuthMiddleware(tokenVerifier: TokenVerifier = verifyEntraAccessToken) {
  return async function authenticate(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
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
        throw new ForbiddenError(
          'Your Microsoft account is not registered in this application. Contact an administrator.',
          'USER_NOT_REGISTERED',
        );
      }

      if (!user.isActive) {
        await recordAuditLog({
          actorUserId: user.id,
          actorEmail: user.email,
          action: 'DEACTIVATED_USER_ACCESS_ATTEMPT',
          req,
        });
        throw new ForbiddenError(
          'Your account has been deactivated. Contact an administrator.',
          'USER_INACTIVE',
        );
      }

      // Bind entraObjectId on first sign-in or update lastLoginAt
      const needsOidLink = !user.entraObjectId;
      const shouldUpdateLogin =
        needsOidLink ||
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
    } catch (err) {
      next(err);
    }
  };
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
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

export async function assertUserCanAccessProperty(
  user: User,
  propertyId: string,
  req?: Request,
): Promise<void> {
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
