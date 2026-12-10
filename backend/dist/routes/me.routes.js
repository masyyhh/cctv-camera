import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
export const meRouter = Router();
meRouter.get('/', async (req, res, next) => {
    try {
        const user = req.user;
        const permissions = user.role === 'ADMIN'
            ? await prisma.property.findMany({
                where: { isActive: true },
                select: { id: true, code: true, name: true },
                orderBy: { code: 'asc' },
            })
            : (await prisma.userPropertyPermission.findMany({
                where: { userId: user.id, property: { isActive: true } },
                include: {
                    property: { select: { id: true, code: true, name: true } },
                },
                orderBy: { property: { code: 'asc' } },
            })).map((p) => p.property);
        res.json({
            user: {
                id: user.id,
                email: user.email,
                displayName: user.displayName,
                role: user.role,
                isActive: user.isActive,
                lastLoginAt: user.lastLoginAt,
            },
            authorizedProperties: permissions,
        });
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=me.routes.js.map