import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { TokenVerifier, VerifiedEntraClaims } from '../src/services/entraAuth.service.js';
import { signStreamToken } from '../src/services/streamToken.service.js';

// In-memory mock store for Prisma
const store = {
  users: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      entraObjectId: 'oid-admin',
      email: 'admin@company.test',
      displayName: 'Admin User',
      role: 'ADMIN' as const,
      isActive: true,
      lastLoginAt: null as Date | null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      entraObjectId: 'oid-emp1',
      email: 'emp1@company.test',
      displayName: 'Employee One',
      role: 'EMPLOYEE' as const,
      isActive: true,
      lastLoginAt: null as Date | null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: '33333333-3333-4333-8333-333333333333',
      entraObjectId: 'oid-inactive',
      email: 'inactive@company.test',
      displayName: 'Inactive Employee',
      role: 'EMPLOYEE' as const,
      isActive: false,
      lastLoginAt: null as Date | null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ],
  properties: [
    {
      id: 'aaaa1111-1111-4111-8111-111111111111',
      code: 'PROP-01',
      name: 'Property 01',
      location: 'Location 1',
      description: 'Desc 1',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: 'aaaa2222-2222-4222-8222-222222222222',
      code: 'PROP-02',
      name: 'Property 02',
      location: 'Location 2',
      description: 'Desc 2',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ],
  nvrs: [
    {
      id: 'bbbb1111-1111-4111-8111-111111111111',
      propertyId: 'aaaa1111-1111-4111-8111-111111111111',
      name: 'NVR-01',
      model: 'Hikvision DS-7604',
      host: '10.10.1.10',
      rtspPort: 554,
      httpPort: 80,
      usernameEnvKey: 'NVR_01_USER',
      passwordEnvKey: 'NVR_01_PASS',
      rtspTransport: 'tcp' as const,
      isOnline: true,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ],
  cameras: [
    {
      id: 'cccc1111-1111-4111-8111-111111111111',
      propertyId: 'aaaa1111-1111-4111-8111-111111111111',
      nvrId: 'bbbb1111-1111-4111-8111-111111111111',
      name: 'Prop 1 Cam 1',
      channelNumber: 1,
      streamType: 'sub',
      streamIdentifier: 'prop1-cam1',
      rtspPathTemplate: '/Streaming/Channels/{channel}02',
      status: 'ONLINE' as const,
      isEnabled: true,
      lastCheckedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: 'cccc2222-2222-4222-8222-222222222222',
      propertyId: 'aaaa2222-2222-4222-8222-222222222222',
      nvrId: 'bbbb1111-1111-4111-8111-111111111111',
      name: 'Prop 2 Cam 1',
      channelNumber: 1,
      streamType: 'sub',
      streamIdentifier: 'prop2-cam1',
      rtspPathTemplate: '/Streaming/Channels/{channel}02',
      status: 'ONLINE' as const,
      isEnabled: true,
      lastCheckedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ],
  permissions: [
    {
      id: 'perm-1',
      userId: '22222222-2222-4222-8222-222222222222',
      propertyId: 'aaaa1111-1111-4111-8111-111111111111',
      assignedById: '11111111-1111-4111-8111-111111111111',
      createdAt: new Date(),
    },
  ],
  auditLogs: [] as Array<Record<string, unknown>>,
};

vi.mock('../src/lib/prisma.js', () => {
  const prismaMock = {
    user: {
      findFirst: vi.fn(async ({ where }: { where: { OR: Array<{ entraObjectId?: string; email?: string }> } }) => {
        return (
          store.users.find((u) =>
            where.OR.some(
              (cond) =>
                (cond.entraObjectId && u.entraObjectId === cond.entraObjectId) ||
                (cond.email && u.email === cond.email),
            ),
          ) ?? null
        );
      }),
      findUnique: vi.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
        return (
          store.users.find(
            (u) => (where.id && u.id === where.id) || (where.email && u.email === where.email),
          ) ?? null
        );
      }),
      findMany: vi.fn(async () =>
        store.users.map((u) => ({
          ...u,
          permissions: store.permissions
            .filter((p) => p.userId === u.id)
            .map((p) => ({
              propertyId: p.propertyId,
              property: store.properties.find((prop) => prop.id === p.propertyId)!,
            })),
        })),
      ),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const created = {
          id: '44444444-4444-4444-8444-444444444444',
          entraObjectId: null,
          email: data.email as string,
          displayName: data.displayName as string,
          role: (data.role as 'ADMIN' | 'EMPLOYEE') ?? 'EMPLOYEE',
          isActive: (data.isActive as boolean) ?? true,
          lastLoginAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        store.users.push(created);
        return { ...created, permissions: [] };
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const idx = store.users.findIndex((u) => u.id === where.id);
        if (idx === -1) throw new Error('Not found');
        store.users[idx] = { ...store.users[idx], ...data };
        return store.users[idx];
      }),
    },
    property: {
      findMany: vi.fn(async ({ where }: { where?: { permissions?: { some?: { userId?: string } } } }) => {
        let list = store.properties;
        const permUserId = where?.permissions?.some?.userId;
        if (permUserId) {
          const allowedIds = new Set(
            store.permissions.filter((p) => p.userId === permUserId).map((p) => p.propertyId),
          );
          list = list.filter((p) => allowedIds.has(p.id));
        }
        return list.map((p) => ({
          ...p,
          nvr: store.nvrs.find((n) => n.propertyId === p.id) ?? null,
          cameras: store.cameras.filter((c) => c.propertyId === p.id),
        }));
      }),
      findUnique: vi.fn(async ({ where }: { where: { id?: string; code?: string } }) => {
        const p = store.properties.find(
          (item) => (where.id && item.id === where.id) || (where.code && item.code === where.code),
        );
        if (!p) return null;
        return {
          ...p,
          nvr: store.nvrs.find((n) => n.propertyId === p.id) ?? null,
          cameras: store.cameras.filter((c) => c.propertyId === p.id),
        };
      }),
    },
    camera: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const c = store.cameras.find((item) => item.id === where.id);
        if (!c) return null;
        return {
          ...c,
          property: store.properties.find((p) => p.id === c.propertyId)!,
        };
      }),
      findMany: vi.fn(async ({ where }: { where: { propertyId: string } }) =>
        store.cameras.filter((c) => c.propertyId === where.propertyId),
      ),
    },
    userPropertyPermission: {
      findUnique: vi.fn(
        async ({
          where,
        }: {
          where: { userId_propertyId: { userId: string; propertyId: string } };
        }) => {
          return (
            store.permissions.find(
              (p) =>
                p.userId === where.userId_propertyId.userId &&
                p.propertyId === where.userId_propertyId.propertyId,
            ) ?? null
          );
        },
      ),
      findMany: vi.fn(async ({ where }: { where: { userId: string } }) =>
        store.permissions
          .filter((p) => p.userId === where.userId)
          .map((p) => ({
            ...p,
            property: store.properties.find((prop) => prop.id === p.propertyId)!,
          })),
      ),
    },
    auditLog: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const entry = { id: `audit-${store.auditLogs.length + 1}`, createdAt: new Date(), ...data };
        store.auditLogs.push(entry);
        return entry;
      }),
      findMany: vi.fn(async () => store.auditLogs),
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<void>) => {
      await fn({
        userPropertyPermission: {
          deleteMany: async ({ where }: { where: { userId: string } }) => {
            store.permissions = store.permissions.filter((p) => p.userId !== where.userId);
          },
          createMany: async ({
            data,
          }: {
            data: Array<{ userId: string; propertyId: string; assignedById: string }>;
          }) => {
            for (const row of data) {
              store.permissions.push({
                id: `perm-${Date.now()}-${Math.random()}`,
                createdAt: new Date(),
                ...row,
              });
            }
          },
        },
      });
    }),
  };

  return { prisma: prismaMock };
});

import { createApp } from '../src/app.js';

const mockClaimsByToken: Record<string, VerifiedEntraClaims> = {
  'token-admin': {
    oid: 'oid-admin',
    tid: 'tenant-1',
    email: 'admin@company.test',
    name: 'Admin User',
    scopes: ['access_as_user'],
  },
  'token-emp1': {
    oid: 'oid-emp1',
    tid: 'tenant-1',
    email: 'emp1@company.test',
    name: 'Employee One',
    scopes: ['access_as_user'],
  },
  'token-inactive': {
    oid: 'oid-inactive',
    tid: 'tenant-1',
    email: 'inactive@company.test',
    name: 'Inactive Employee',
    scopes: ['access_as_user'],
  },
  'token-unregistered': {
    oid: 'oid-stranger',
    tid: 'tenant-1',
    email: 'stranger@company.test',
    name: 'Stranger',
    scopes: ['access_as_user'],
  },
};

const testTokenVerifier: TokenVerifier = async (token: string) => {
  const claims = mockClaimsByToken[token];
  if (!claims) {
    throw new Error('Invalid token');
  }
  return claims;
};

describe('Authorization & RBAC Integration Tests', () => {
  const app = createApp({ tokenVerifier: testTokenVerifier });

  beforeEach(() => {
    store.auditLogs.length = 0;
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/properties');
    expect(res.status).toBe(401);
  });

  it('rejects unregistered Microsoft 365 users with 403', async () => {
    const res = await request(app)
      .get('/api/me')
      .set('Authorization', 'Bearer token-unregistered');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('USER_NOT_REGISTERED');
  });

  it('rejects deactivated users with 403', async () => {
    const res = await request(app)
      .get('/api/me')
      .set('Authorization', 'Bearer token-inactive');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('USER_INACTIVE');
  });

  it('restricts EMPLOYEE to only assigned properties', async () => {
    const res = await request(app)
      .get('/api/properties')
      .set('Authorization', 'Bearer token-emp1');
    expect(res.status).toBe(200);
    expect(res.body.properties).toHaveLength(1);
    expect(res.body.properties[0].code).toBe('PROP-01');
  });

  it('blocks EMPLOYEE from accessing an unassigned property or its cameras', async () => {
    const propRes = await request(app)
      .get('/api/properties/aaaa2222-2222-4222-8222-222222222222')
      .set('Authorization', 'Bearer token-emp1');
    expect(propRes.status).toBe(403);

    const camRes = await request(app)
      .get('/api/properties/aaaa2222-2222-4222-8222-222222222222/cameras')
      .set('Authorization', 'Bearer token-emp1');
    expect(camRes.status).toBe(403);
  });

  it('blocks EMPLOYEE from creating a camera session on an unauthorized property', async () => {
    const res = await request(app)
      .post('/api/cameras/cccc2222-2222-4222-8222-222222222222/session')
      .set('Authorization', 'Bearer token-emp1');
    expect(res.status).toBe(403);
  });

  it('allows EMPLOYEE to create a camera session on an authorized property without exposing RTSP URL', async () => {
    const res = await request(app)
      .post('/api/cameras/cccc1111-1111-4111-8111-111111111111/session')
      .set('Authorization', 'Bearer token-emp1');
    expect(res.status).toBe(201);
    expect(res.body.session.streamIdentifier).toBe('prop1-cam1');
    expect(res.body.session.webrtcWhepUrl).toContain('/stream/prop1-cam1/whep?token=');
    expect(JSON.stringify(res.body)).not.toContain('rtsp://');
  });

  it('blocks EMPLOYEE from all admin endpoints', async () => {
    const usersRes = await request(app)
      .get('/api/admin/users')
      .set('Authorization', 'Bearer token-emp1');
    expect(usersRes.status).toBe(403);

    const auditRes = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', 'Bearer token-emp1');
    expect(auditRes.status).toBe(403);
  });

  it('allows ADMIN to view all properties, register users, and view audit logs', async () => {
    const propRes = await request(app)
      .get('/api/properties')
      .set('Authorization', 'Bearer token-admin');
    expect(propRes.status).toBe(200);
    expect(propRes.body.properties).toHaveLength(2);

    const createRes = await request(app)
      .post('/api/admin/users')
      .set('Authorization', 'Bearer token-admin')
      .send({
        email: 'newemp@company.test',
        displayName: 'New Employee',
        role: 'EMPLOYEE',
      });
    expect(createRes.status).toBe(201);

    const auditRes = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', 'Bearer token-admin');
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.logs.length).toBeGreaterThan(0);
  });

  it('prevents an ADMIN from deactivating their own account', async () => {
    const res = await request(app)
      .patch('/api/admin/users/11111111-1111-4111-8111-111111111111/status')
      .set('Authorization', 'Bearer token-admin')
      .send({ isActive: false });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SELF_DEACTIVATION_FORBIDDEN');
  });

  it('validates MediaMTX internal auth webhook tokens and path matching', async () => {
    const { token } = await signStreamToken({
      userId: '22222222-2222-4222-8222-222222222222',
      propertyId: 'aaaa1111-1111-4111-8111-111111111111',
      cameraId: 'cccc1111-1111-4111-8111-111111111111',
      streamIdentifier: 'prop1-cam1',
    });

    const validRes = await request(app)
      .post('/api/internal/mediamtx/auth')
      .send({ action: 'read', path: 'prop1-cam1', query: `token=${token}` });
    expect(validRes.status).toBe(200);

    const wrongPathRes = await request(app)
      .post('/api/internal/mediamtx/auth')
      .send({ action: 'read', path: 'prop2-cam1', query: `token=${token}` });
    expect(wrongPathRes.status).toBe(403);

    const missingTokenRes = await request(app)
      .post('/api/internal/mediamtx/auth')
      .send({ action: 'read', path: 'prop1-cam1', query: '' });
    expect(missingTokenRes.status).toBe(401);
  });
});
