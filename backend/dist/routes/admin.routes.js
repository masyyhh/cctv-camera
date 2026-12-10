import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError, ConflictError, NotFoundError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { recordAuditLog } from '../services/audit.service.js';
import { refreshCameraStatusesFromMediaMTX, syncCameraPathToMediaMTX, } from '../services/mediamtx.service.js';
export const adminRouter = Router();
// All admin routes strictly require ADMIN role
adminRouter.use(requireRole('ADMIN'));
const uuidParamsSchema = z.object({
    id: z.string().uuid(),
});
const createUserBodySchema = z.object({
    email: z.string().email().transform((v) => v.trim().toLowerCase()),
    displayName: z.string().min(2).max(120).trim(),
    role: z.enum(['ADMIN', 'EMPLOYEE']).default('EMPLOYEE'),
    isActive: z.boolean().default(true),
    propertyIds: z.array(z.string().uuid()).optional(),
});
const updatePermissionsBodySchema = z.object({
    propertyIds: z.array(z.string().uuid()),
});
const updateUserStatusBodySchema = z.object({
    isActive: z.boolean(),
});
const createPropertyBodySchema = z.object({
    code: z.string().min(2).max(32).trim(),
    name: z.string().min(2).max(120).trim(),
    location: z.string().min(2).max(200).trim(),
    description: z.string().max(500).trim().optional(),
    isActive: z.boolean().default(true),
    nvr: z
        .object({
        name: z.string().min(2).max(120).trim(),
        model: z.string().min(2).max(120).trim().default('Hikvision DS-7600 Series'),
        host: z.string().min(3).max(255).trim(),
        rtspPort: z.number().int().min(1).max(65535).default(554),
        httpPort: z.number().int().min(1).max(65535).default(80),
        usernameEnvKey: z.string().min(2).max(64).trim(),
        passwordEnvKey: z.string().min(2).max(64).trim(),
        rtspTransport: z.enum(['tcp', 'udp']).default('tcp'),
        notes: z.string().max(500).trim().optional(),
    })
        .optional(),
});
const updatePropertyBodySchema = z.object({
    name: z.string().min(2).max(120).trim().optional(),
    location: z.string().min(2).max(200).trim().optional(),
    description: z.string().max(500).trim().nullable().optional(),
    isActive: z.boolean().optional(),
});
const updateNvrBodySchema = z.object({
    name: z.string().min(2).max(120).trim().optional(),
    model: z.string().min(2).max(120).trim().optional(),
    host: z.string().min(3).max(255).trim().optional(),
    rtspPort: z.number().int().min(1).max(65535).optional(),
    httpPort: z.number().int().min(1).max(65535).optional(),
    usernameEnvKey: z.string().min(2).max(64).trim().optional(),
    passwordEnvKey: z.string().min(2).max(64).trim().optional(),
    rtspTransport: z.enum(['tcp', 'udp']).optional(),
    isOnline: z.boolean().optional(),
    notes: z.string().max(500).trim().nullable().optional(),
});
const updateCameraBodySchema = z.object({
    name: z.string().min(2).max(120).trim().optional(),
    channelNumber: z.number().int().min(1).max(64).optional(),
    streamType: z.enum(['main', 'sub']).optional(),
    rtspPathTemplate: z
        .string()
        .min(3)
        .max(200)
        .regex(/^\/[A-Za-z0-9_./{}-]+$/, 'Invalid RTSP path template')
        .optional(),
    isEnabled: z.boolean().optional(),
});
const auditQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(200).default(50),
    action: z.string().max(64).optional(),
});
// --- Users & Permissions ---
adminRouter.get('/users', async (_req, res, next) => {
    try {
        const users = await prisma.user.findMany({
            orderBy: [{ role: 'asc' }, { displayName: 'asc' }],
            select: {
                id: true,
                email: true,
                displayName: true,
                role: true,
                isActive: true,
                lastLoginAt: true,
                createdAt: true,
                permissions: {
                    select: {
                        propertyId: true,
                        property: {
                            select: { id: true, code: true, name: true },
                        },
                    },
                },
            },
        });
        res.json({ users });
    }
    catch (err) {
        next(err);
    }
});
adminRouter.post('/users', validate({ body: createUserBodySchema }), async (req, res, next) => {
    try {
        const actor = req.user;
        const { email, displayName, role, isActive, propertyIds } = req.body;
        const existing = await prisma.user.findUnique({ where: { email } });
        if (existing) {
            throw new ConflictError(`A user with email ${email} already exists`);
        }
        const user = await prisma.user.create({
            data: {
                email,
                displayName,
                role,
                isActive,
                ...(propertyIds && propertyIds.length > 0
                    ? {
                        permissions: {
                            create: propertyIds.map((propertyId) => ({
                                propertyId,
                                assignedById: actor.id,
                            })),
                        },
                    }
                    : {}),
            },
            select: {
                id: true,
                email: true,
                displayName: true,
                role: true,
                isActive: true,
                createdAt: true,
                permissions: {
                    select: {
                        propertyId: true,
                        property: { select: { id: true, code: true, name: true } },
                    },
                },
            },
        });
        await recordAuditLog({
            actorUserId: actor.id,
            actorEmail: actor.email,
            action: 'USER_CREATED',
            targetType: 'User',
            targetId: user.id,
            metadata: { email: user.email, role: user.role, propertyIds: propertyIds ?? [] },
            req,
        });
        res.status(201).json({ user });
    }
    catch (err) {
        next(err);
    }
});
adminRouter.put('/users/:id/permissions', validate({ params: uuidParamsSchema, body: updatePermissionsBodySchema }), async (req, res, next) => {
    try {
        const actor = req.user;
        const userId = String(req.params.id);
        const { propertyIds } = req.body;
        const targetUser = await prisma.user.findUnique({ where: { id: userId } });
        if (!targetUser) {
            throw new NotFoundError('User not found');
        }
        const uniquePropertyIds = Array.from(new Set(propertyIds));
        await prisma.$transaction(async (tx) => {
            await tx.userPropertyPermission.deleteMany({ where: { userId } });
            if (uniquePropertyIds.length > 0) {
                await tx.userPropertyPermission.createMany({
                    data: uniquePropertyIds.map((propertyId) => ({
                        userId,
                        propertyId,
                        assignedById: actor.id,
                    })),
                });
            }
        });
        const updatedPermissions = await prisma.userPropertyPermission.findMany({
            where: { userId },
            select: {
                propertyId: true,
                property: { select: { id: true, code: true, name: true } },
            },
        });
        await recordAuditLog({
            actorUserId: actor.id,
            actorEmail: actor.email,
            action: 'PERMISSION_UPDATED',
            targetType: 'User',
            targetId: userId,
            metadata: { targetEmail: targetUser.email, propertyIds: uniquePropertyIds },
            req,
        });
        res.json({ userId, permissions: updatedPermissions });
    }
    catch (err) {
        next(err);
    }
});
adminRouter.patch('/users/:id/status', validate({ params: uuidParamsSchema, body: updateUserStatusBodySchema }), async (req, res, next) => {
    try {
        const actor = req.user;
        const userId = String(req.params.id);
        const { isActive } = req.body;
        const existing = await prisma.user.findUnique({ where: { id: userId } });
        if (!existing) {
            throw new NotFoundError('User not found');
        }
        if (userId === actor.id && !isActive) {
            throw new BadRequestError('Administrators cannot deactivate their own account', undefined, 'SELF_DEACTIVATION_FORBIDDEN');
        }
        const user = await prisma.user.update({
            where: { id: userId },
            data: { isActive },
            select: {
                id: true,
                email: true,
                displayName: true,
                role: true,
                isActive: true,
            },
        });
        await recordAuditLog({
            actorUserId: actor.id,
            actorEmail: actor.email,
            action: 'USER_STATUS_CHANGED',
            targetType: 'User',
            targetId: userId,
            metadata: { targetEmail: user.email, isActive },
            req,
        });
        res.json({ user });
    }
    catch (err) {
        next(err);
    }
});
// --- Properties, NVRs, Cameras ---
adminRouter.get('/properties', async (_req, res, next) => {
    try {
        const properties = await prisma.property.findMany({
            orderBy: { code: 'asc' },
            include: {
                nvr: true,
                cameras: {
                    orderBy: { channelNumber: 'asc' },
                },
            },
        });
        res.json({ properties });
    }
    catch (err) {
        next(err);
    }
});
adminRouter.post('/properties', validate({ body: createPropertyBodySchema }), async (req, res, next) => {
    try {
        const actor = req.user;
        const { code, name, location, description, isActive, nvr } = req.body;
        const existing = await prisma.property.findUnique({ where: { code } });
        if (existing) {
            throw new ConflictError(`Property with code ${code} already exists`);
        }
        const property = await prisma.property.create({
            data: {
                code,
                name,
                location,
                description,
                isActive,
                ...(nvr ? { nvr: { create: nvr } } : {}),
            },
            include: {
                nvr: true,
                cameras: true,
            },
        });
        await recordAuditLog({
            actorUserId: actor.id,
            actorEmail: actor.email,
            action: 'PROPERTY_CREATED',
            targetType: 'Property',
            targetId: property.id,
            metadata: { code: property.code, name: property.name },
            req,
        });
        res.status(201).json({ property });
    }
    catch (err) {
        next(err);
    }
});
adminRouter.put('/properties/:id', validate({ params: uuidParamsSchema, body: updatePropertyBodySchema }), async (req, res, next) => {
    try {
        const actor = req.user;
        const propertyId = String(req.params.id);
        const existing = await prisma.property.findUnique({ where: { id: propertyId } });
        if (!existing) {
            throw new NotFoundError('Property not found');
        }
        const property = await prisma.property.update({
            where: { id: propertyId },
            data: req.body,
            include: {
                nvr: true,
                cameras: { orderBy: { channelNumber: 'asc' } },
            },
        });
        await recordAuditLog({
            actorUserId: actor.id,
            actorEmail: actor.email,
            action: 'PROPERTY_UPDATED',
            targetType: 'Property',
            targetId: property.id,
            metadata: req.body,
            req,
        });
        res.json({ property });
    }
    catch (err) {
        next(err);
    }
});
adminRouter.put('/nvrs/:id', validate({ params: uuidParamsSchema, body: updateNvrBodySchema }), async (req, res, next) => {
    try {
        const actor = req.user;
        const nvrId = String(req.params.id);
        const existing = await prisma.nVR.findUnique({
            where: { id: nvrId },
            include: { cameras: { select: { id: true } } },
        });
        if (!existing) {
            throw new NotFoundError('NVR not found');
        }
        const nvr = await prisma.nVR.update({
            where: { id: nvrId },
            data: req.body,
        });
        const syncResults = await Promise.all(existing.cameras.map((c) => syncCameraPathToMediaMTX(c.id)));
        await recordAuditLog({
            actorUserId: actor.id,
            actorEmail: actor.email,
            action: 'NVR_UPDATED',
            targetType: 'NVR',
            targetId: nvr.id,
            metadata: { ...req.body, syncResults },
            req,
        });
        res.json({ nvr, syncResults });
    }
    catch (err) {
        next(err);
    }
});
adminRouter.put('/cameras/:id', validate({ params: uuidParamsSchema, body: updateCameraBodySchema }), async (req, res, next) => {
    try {
        const actor = req.user;
        const cameraId = String(req.params.id);
        const existing = await prisma.camera.findUnique({ where: { id: cameraId } });
        if (!existing) {
            throw new NotFoundError('Camera not found');
        }
        const camera = await prisma.camera.update({
            where: { id: cameraId },
            data: req.body,
        });
        const syncResult = await syncCameraPathToMediaMTX(camera.id);
        await recordAuditLog({
            actorUserId: actor.id,
            actorEmail: actor.email,
            action: 'CAMERA_UPDATED',
            targetType: 'Camera',
            targetId: camera.id,
            metadata: { ...req.body, syncResult },
            req,
        });
        res.json({ camera, syncResult });
    }
    catch (err) {
        next(err);
    }
});
adminRouter.post('/cameras/refresh-status', async (_req, res, next) => {
    try {
        const result = await refreshCameraStatusesFromMediaMTX();
        res.json(result);
    }
    catch (err) {
        next(err);
    }
});
// --- Audit Logs ---
adminRouter.get('/audit-logs', validate({ query: auditQuerySchema }), async (req, res, next) => {
    try {
        const { limit, action } = req.query;
        const logs = await prisma.auditLog.findMany({
            where: action ? { action } : undefined,
            orderBy: { createdAt: 'desc' },
            take: limit,
            include: {
                actor: {
                    select: { id: true, displayName: true, email: true, role: true },
                },
            },
        });
        res.json({ logs });
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=admin.routes.js.map