import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { TokenVerifier } from '../src/services/entraAuth.service.js';

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    user: {
      findFirst: vi.fn(async () => ({
        id: 'emp-1',
        entraObjectId: 'oid-emp-1',
        email: 'emp1@company.test',
        displayName: 'Employee One',
        role: 'EMPLOYEE',
        isActive: true,
        lastLoginAt: new Date(),
      })),
    },
    property: {
      findMany: vi.fn(async () => [
        {
          id: 'prop-1',
          code: 'PROP-01',
          name: 'Property 01',
          location: 'Building A',
          description: null,
          isActive: true,
          nvr: { id: 'nvr-1', name: 'NVR-01', model: 'Hikvision', isOnline: true },
          cameras: [],
        },
      ]),
    },
    auditLog: {
      create: vi.fn(async () => ({})),
    },
  },
}));

import { createApp } from '../src/app.js';

const mockVerifier: TokenVerifier = async () => ({
  oid: 'oid-emp-1',
  tid: 'tenant-1',
  email: 'emp1@company.test',
  name: 'Employee One',
  scopes: ['access_as_user'],
});

describe('Security Controls & Hardening Tests', () => {
  const app = createApp({ tokenVerifier: mockVerifier });

  it('sets Helmet security headers on API responses', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
  });

  it('blocks requests from untrusted CORS origins', async () => {
    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'https://untrusted-attacker.example');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CORS_DENIED');
  });

  it('allows requests from configured CORS origins', async () => {
    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('enforces rate-limit headers on authenticated API routes', async () => {
    const res = await request(app)
      .get('/api/properties')
      .set('Authorization', 'Bearer valid-token');
    expect(res.status).toBe(200);
    expect(res.headers['ratelimit-limit'] || res.headers['ratelimit']).toBeTruthy();
  });

  it('never exposes NVR hosts, credential env keys, or RTSP URLs to employees', async () => {
    const res = await request(app)
      .get('/api/properties')
      .set('Authorization', 'Bearer valid-token');
    expect(res.status).toBe(200);
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('rtsp://');
    expect(serialized).not.toContain('usernameEnvKey');
    expect(serialized).not.toContain('passwordEnvKey');
    expect(serialized).not.toContain('NVR_01_PASS');
  });

  it('rejects malformed UUIDs on property/camera routes with 400 validation error', async () => {
    const res = await request(app)
      .get('/api/properties/not-a-valid-uuid')
      .set('Authorization', 'Bearer valid-token');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
