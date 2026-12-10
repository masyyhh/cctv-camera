import dotenv from 'dotenv';
import { z } from 'zod';
dotenv.config({ path: '../.env' });
dotenv.config();
const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    CORS_ALLOWED_ORIGINS: z.string().default('http://localhost:5173,http://localhost'),
    AZURE_TENANT_ID: z.string().default(''),
    AZURE_BACKEND_CLIENT_ID: z.string().default(''),
    AZURE_BACKEND_AUDIENCE: z.string().default(''),
    AZURE_REQUIRED_SCOPE: z.string().default('access_as_user'),
    CAMERA_STREAM_SECRET: z
        .string()
        .min(16, 'CAMERA_STREAM_SECRET must be at least 16 characters')
        .default('dev-only-insecure-stream-secret-change-me'),
    MEDIAMTX_API_URL: z.string().default('http://mediamtx:9997'),
    STREAM_PUBLIC_BASE_URL: z.string().default('/stream'),
    HLS_PUBLIC_BASE_URL: z.string().default('/hls'),
    DEV_AUTH_BYPASS: z.enum(['true', 'false']).default('false'),
    SEED_ADMIN_EMAIL: z.string().default('admin@yourcompany.com'),
});
const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
    console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
    process.exit(1);
}
export const env = parsed.data;
if (env.NODE_ENV === 'production') {
    if (env.DEV_AUTH_BYPASS === 'true') {
        console.error('DEV_AUTH_BYPASS must NEVER be enabled in production.');
        process.exit(1);
    }
    if (!env.AZURE_TENANT_ID || !env.AZURE_BACKEND_CLIENT_ID) {
        console.error('AZURE_TENANT_ID and AZURE_BACKEND_CLIENT_ID are required in production.');
        process.exit(1);
    }
    if (env.CAMERA_STREAM_SECRET.includes('dev-only-insecure')) {
        console.error('CAMERA_STREAM_SECRET must be set to a strong secret in production.');
        process.exit(1);
    }
}
export const allowedOrigins = env.CORS_ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
//# sourceMappingURL=env.js.map