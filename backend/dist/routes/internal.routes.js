import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { verifyStreamToken } from '../services/streamToken.service.js';
export const internalRouter = Router();
/**
 * Internal webhook called by MediaMTX (`authMethod: http`) to authorize
 * WebRTC/HLS playback requests using short-lived signed camera session JWTs.
 * Never exposed through Nginx reverse proxy.
 */
internalRouter.post('/mediamtx/auth', async (req, res) => {
    try {
        const body = (req.body ?? {});
        // Allow internal MediaMTX RTSP/publisher actions only if not client read
        if (body.action !== 'read' && body.action !== 'playback') {
            res.status(401).json({ error: 'Unauthorized action' });
            return;
        }
        const searchParams = new URLSearchParams(body.query ?? '');
        const token = searchParams.get('token');
        if (!token) {
            res.status(401).json({ error: 'Missing stream session token' });
            return;
        }
        const claims = await verifyStreamToken(token);
        if (!claims) {
            res.status(401).json({ error: 'Invalid or expired stream session token' });
            return;
        }
        // Ensure the token is scoped to the exact stream path being requested
        const requestedPath = (body.path ?? '').replace(/^\/+/, '');
        if (requestedPath !== claims.streamIdentifier) {
            res.status(403).json({ error: 'Token does not match requested stream path' });
            return;
        }
        // Re-verify user is still active and authorized for the property
        const user = await prisma.user.findUnique({
            where: { id: claims.userId },
            select: { id: true, role: true, isActive: true },
        });
        if (!user || !user.isActive) {
            res.status(403).json({ error: 'User is inactive or missing' });
            return;
        }
        if (user.role !== 'ADMIN') {
            const perm = await prisma.userPropertyPermission.findUnique({
                where: {
                    userId_propertyId: {
                        userId: user.id,
                        propertyId: claims.propertyId,
                    },
                },
            });
            if (!perm) {
                res.status(403).json({ error: 'Property permission revoked' });
                return;
            }
        }
        res.status(200).json({ ok: true });
    }
    catch (err) {
        console.error('MediaMTX auth webhook error:', err);
        res.status(500).json({ error: 'Internal auth check error' });
    }
});
//# sourceMappingURL=internal.routes.js.map