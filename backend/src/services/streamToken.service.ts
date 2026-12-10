import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env.js';

const STREAM_TOKEN_ISSUER = 'company-cctv-backend';
const STREAM_TOKEN_AUDIENCE = 'mediamtx-playback';
const STREAM_TOKEN_TTL_SECONDS = 300; // 5 minutes

export interface StreamTokenPayload {
  userId: string;
  propertyId: string;
  cameraId: string;
  streamIdentifier: string;
}

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(env.CAMERA_STREAM_SECRET);
}

export async function signStreamToken(
  payload: StreamTokenPayload,
): Promise<{ token: string; expiresAt: string }> {
  const expiresAtDate = new Date(Date.now() + STREAM_TOKEN_TTL_SECONDS * 1000);

  const token = await new SignJWT({
    uid: payload.userId,
    pid: payload.propertyId,
    cid: payload.cameraId,
    sid: payload.streamIdentifier,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(STREAM_TOKEN_ISSUER)
    .setAudience(STREAM_TOKEN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${STREAM_TOKEN_TTL_SECONDS}s`)
    .sign(getSecretKey());

  return {
    token,
    expiresAt: expiresAtDate.toISOString(),
  };
}

export async function verifyStreamToken(token: string): Promise<StreamTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      issuer: STREAM_TOKEN_ISSUER,
      audience: STREAM_TOKEN_AUDIENCE,
      algorithms: ['HS256'],
    });

    if (
      typeof payload.uid !== 'string' ||
      typeof payload.pid !== 'string' ||
      typeof payload.cid !== 'string' ||
      typeof payload.sid !== 'string'
    ) {
      return null;
    }

    return {
      userId: payload.uid,
      propertyId: payload.pid,
      cameraId: payload.cid,
      streamIdentifier: payload.sid,
    };
  } catch {
    return null;
  }
}

export function buildStreamUrls(streamIdentifier: string, token: string) {
  const encodedToken = encodeURIComponent(token);
  const streamBase = env.STREAM_PUBLIC_BASE_URL.replace(/\/$/, '');
  const hlsBase = env.HLS_PUBLIC_BASE_URL.replace(/\/$/, '');

  return {
    webrtcWhepUrl: `${streamBase}/${encodeURIComponent(streamIdentifier)}/whep?token=${encodedToken}`,
    hlsUrl: `${hlsBase}/${encodeURIComponent(streamIdentifier)}/index.m3u8?token=${encodedToken}`,
  };
}
