import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError, NotFoundError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { assertUserCanAccessProperty } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { recordAuditLog } from '../services/audit.service.js';
import { buildStreamUrls, signStreamToken } from '../services/streamToken.service.js';
export const camerasRouter = Router();
const cameraIdParamsSchema = z.object({
    id: z.string().uuid(),
});
camerasRouter.post('/:id/session', validate({ params: cameraIdParamsSchema }), async (req, res, next) => {
    try {
        const user = req.user;
        const cameraId = String(req.params.id);
        const camera = await prisma.camera.findUnique({
            where: { id: cameraId },
            include: {
                property: { select: { id: true, name: true, isActive: true } },
            },
        });
        if (!camera) {
            throw new NotFoundError('Camera not found');
        }
        await assertUserCanAccessProperty(user, camera.propertyId, req);
        if (!camera.property.isActive) {
            throw new BadRequestError('Property is currently inactive', undefined, 'PROPERTY_INACTIVE');
        }
        if (!camera.isEnabled) {
            throw new BadRequestError('Camera is currently disabled', undefined, 'CAMERA_DISABLED');
        }
        const { token, expiresAt } = await signStreamToken({
            userId: user.id,
            propertyId: camera.propertyId,
            cameraId: camera.id,
            streamIdentifier: camera.streamIdentifier,
        });
        const urls = buildStreamUrls(camera.streamIdentifier, token);
        await recordAuditLog({
            actorUserId: user.id,
            actorEmail: user.email,
            action: 'CAMERA_SESSION_CREATED',
            targetType: 'Camera',
            targetId: camera.id,
            metadata: {
                propertyId: camera.propertyId,
                streamIdentifier: camera.streamIdentifier,
            },
            req,
        });
        res.status(201).json({
            session: {
                cameraId: camera.id,
                cameraName: camera.name,
                streamIdentifier: camera.streamIdentifier,
                status: camera.status,
                webrtcWhepUrl: urls.webrtcWhepUrl,
                hlsUrl: urls.hlsUrl,
                expiresAt,
            },
        });
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=cameras.routes.js.map