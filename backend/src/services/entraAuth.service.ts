import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { env } from '../config/env.js';
import { UnauthorizedError } from '../lib/errors.js';

export interface VerifiedEntraClaims {
  oid: string;
  tid: string;
  email: string;
  name: string;
  scopes: string[];
}

export type TokenVerifier = (token: string) => Promise<VerifiedEntraClaims>;

let jwksCache: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks(tenantId: string) {
  if (!jwksCache) {
    const jwksUri = new URL(
      `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/discovery/v2.0/keys`,
    );
    jwksCache = createRemoteJWKSet(jwksUri);
  }
  return jwksCache;
}

function extractEmail(payload: JWTPayload): string {
  const candidate =
    (typeof payload.preferred_username === 'string' && payload.preferred_username) ||
    (typeof payload.upn === 'string' && payload.upn) ||
    (typeof payload.email === 'string' && payload.email) ||
    '';

  return candidate.trim().toLowerCase();
}

export async function verifyEntraAccessToken(token: string): Promise<VerifiedEntraClaims> {
  if (env.NODE_ENV === 'development' && env.DEV_AUTH_BYPASS === 'true') {
    if (token === 'dev-admin') {
      return {
        oid: 'dev-oid-admin',
        tid: 'dev-tenant',
        email: env.SEED_ADMIN_EMAIL.toLowerCase(),
        name: 'System Administrator (Dev)',
        scopes: [env.AZURE_REQUIRED_SCOPE],
      };
    }
    if (token.startsWith('dev-user:')) {
      const email = token.slice('dev-user:'.length).trim().toLowerCase();
      return {
        oid: `dev-oid-${email}`,
        tid: 'dev-tenant',
        email,
        name: email,
        scopes: [env.AZURE_REQUIRED_SCOPE],
      };
    }
  }

  if (!env.AZURE_TENANT_ID || !env.AZURE_BACKEND_CLIENT_ID) {
    throw new UnauthorizedError(
      'Microsoft Entra ID authentication is not configured on the server',
      'AUTH_NOT_CONFIGURED',
    );
  }

  const expectedAudiences = [
    env.AZURE_BACKEND_AUDIENCE,
    env.AZURE_BACKEND_CLIENT_ID,
    `api://${env.AZURE_BACKEND_CLIENT_ID}`,
  ].filter(Boolean);

  const expectedIssuers = [
    `https://login.microsoftonline.com/${env.AZURE_TENANT_ID}/v2.0`,
    `https://sts.windows.net/${env.AZURE_TENANT_ID}/`,
  ];

  let payload: JWTPayload;
  try {
    const result = await jwtVerify(token, getJwks(env.AZURE_TENANT_ID), {
      issuer: expectedIssuers,
      audience: expectedAudiences,
      algorithms: ['RS256'],
    });
    payload = result.payload;
  } catch (err) {
    throw new UnauthorizedError('Invalid or expired Microsoft access token', 'INVALID_TOKEN');
  }

  const tid = typeof payload.tid === 'string' ? payload.tid : '';
  if (tid !== env.AZURE_TENANT_ID) {
    throw new UnauthorizedError('Token does not belong to the authorized company tenant', 'INVALID_TENANT');
  }

  const scpRaw = typeof payload.scp === 'string' ? payload.scp : '';
  const scopes = scpRaw.split(' ').map((s) => s.trim()).filter(Boolean);
  if (env.AZURE_REQUIRED_SCOPE && !scopes.includes(env.AZURE_REQUIRED_SCOPE)) {
    throw new UnauthorizedError(
      `Missing required API scope: ${env.AZURE_REQUIRED_SCOPE}`,
      'INSUFFICIENT_SCOPE',
    );
  }

  const oid = typeof payload.oid === 'string' ? payload.oid : payload.sub ?? '';
  const email = extractEmail(payload);
  if (!oid || !email) {
    throw new UnauthorizedError('Token is missing required identity claims (oid/email)', 'INVALID_CLAIMS');
  }

  const name = typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : email;

  return {
    oid,
    tid,
    email,
    name,
    scopes,
  };
}
