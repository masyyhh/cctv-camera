import { Router } from 'express';
import { z } from 'zod';
import { NotFoundError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { assertUserCanAccessProperty } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
export const propertiesRouter = Router();
const propertyIdParamsSchema = z.object({
    id: z.string().uuid(),
});
propertiesRouter.get('/', async (req, res, next) => {
    try {
        const user = req.user;
        const whereClause = user.role === 'ADMIN'
            ? { isActive: true }
            : {
                isActive: true,
                permissions: {
                    some: { userId: user.id },
                },
            };
        const properties = await prisma.property.findMany({
            where: whereClause,
            orderBy: { code: 'asc' },
            select: {
                id: true,
                code: true,
                name: true,
                location: true,
                description: true,
                isActive: true,
                cameras: {
                    orderBy: { channelNumber: 'asc' },
                    select: {
                        id: true,
                        name: true,
                        channelNumber: true,
                        streamIdentifier: true,
                        status: true,
                        isEnabled: true,
                        lastCheckedAt: true,
                    },
                },
                nvr: {
                    select: {
                        id: true,
                        name: true,
                        model: true,
                        isOnline: true,
                    },
                },
            },
        });
        res.json({ properties });
    }
    catch (err) {
        next(err);
    }
});
propertiesRouter.get('/:id', validate({ params: propertyIdParamsSchema }), async (req, res, next) => {
    try {
        const user = req.user;
        const propertyId = String(req.params.id);
        await assertUserCanAccessProperty(user, propertyId, req);
        const property = await prisma.property.findUnique({
            where: { id: propertyId },
            select: {
                id: true,
                code: true,
                name: true,
                location: true,
                description: true,
                isActive: true,
                nvr: {
                    select: {
                        id: true,
                        name: true,
                        model: true,
                        isOnline: true,
                    },
                },
                cameras: {
                    orderBy: { channelNumber: 'asc' },
                    select: {
                        id: true,
                        name: true,
                        channelNumber: true,
                        streamType: true,
                        streamIdentifier: true,
                        status: true,
                        isEnabled: true,
                        lastCheckedAt: true,
                    },
                },
            },
        });
        if (!property) {
            throw new NotFoundError('Property not found');
        }
        res.json({ property });
    }
    catch (err) {
        next(err);
    }
});
propertiesRouter.get('/:id/cameras', validate({ params: propertyIdParamsSchema }), async (req, res, next) => {
    try {
        const user = req.user;
        const propertyId = String(req.params.id);
        await assertUserCanAccessProperty(user, propertyId, req);
        const property = await prisma.property.findUnique({
            where: { id: propertyId },
            select: { id: true },
        });
        if (!property) {
            throw new NotFoundError('Property not found');
        }
        const cameras = await prisma.camera.findMany({
            where: { propertyId },
            orderBy: { channelNumber: 'asc' },
            select: {
                id: true,
                propertyId: true,
                name: true,
                channelNumber: true,
                streamType: true,
                streamIdentifier: true,
                status: true,
                isEnabled: true,
                lastCheckedAt: true,
            },
        });
        res.json({ cameras });
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=properties.routes.js.map