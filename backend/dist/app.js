import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { allowedOrigins } from './config/env.js';
import { errorHandler, ForbiddenError } from './lib/errors.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { adminRouter } from './routes/admin.routes.js';
import { camerasRouter } from './routes/cameras.routes.js';
import { internalRouter } from './routes/internal.routes.js';
import { meRouter } from './routes/me.routes.js';
import { propertiesRouter } from './routes/properties.routes.js';
import { verifyEntraAccessToken } from './services/entraAuth.service.js';
export function createApp(options = {}) {
    const app = express();
    const authenticate = createAuthMiddleware(options.tokenVerifier ?? verifyEntraAccessToken);
    app.set('trust proxy', 1);
    app.use(helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", 'data:'],
                connectSrc: ["'self'"],
            },
        },
        crossOriginResourcePolicy: { policy: 'same-origin' },
    }));
    app.use(cors({
        origin(origin, callback) {
            // Allow server-to-server / curl / same-origin requests with no Origin header
            if (!origin) {
                callback(null, true);
                return;
            }
            if (allowedOrigins.includes(origin)) {
                callback(null, true);
                return;
            }
            callback(new ForbiddenError(`Origin ${origin} not allowed by CORS`, 'CORS_DENIED'));
        },
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Authorization', 'Content-Type'],
    }));
    app.use(express.json({ limit: '100kb' }));
    const apiLimiter = rateLimit({
        windowMs: 60 * 1000,
        limit: 120,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: {
            error: {
                code: 'RATE_LIMITED',
                message: 'Too many requests, please try again later.',
            },
        },
    });
    const sessionLimiter = rateLimit({
        windowMs: 60 * 1000,
        limit: 30,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: {
            error: {
                code: 'RATE_LIMITED',
                message: 'Too many camera session requests, please try again shortly.',
            },
        },
    });
    app.get('/api/health', (_req, res) => {
        res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });
    // Internal MediaMTX auth webhook (blocked at Nginx /api/internal/)
    app.use('/api/internal', internalRouter);
    // Authenticated public API routes
    app.use('/api', apiLimiter);
    app.use('/api/me', authenticate, meRouter);
    app.use('/api/properties', authenticate, propertiesRouter);
    app.use('/api/cameras', sessionLimiter, authenticate, camerasRouter);
    app.use('/api/admin', authenticate, adminRouter);
    app.use(errorHandler);
    return app;
}
//# sourceMappingURL=app.js.map