import { CameraStatus } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';

interface MediaMTXPathItem {
  name: string;
  ready?: boolean;
  source?: {
    type?: string;
    id?: string;
  } | null;
}

interface MediaMTXPathsResponse {
  items?: MediaMTXPathItem[];
}

/**
 * Builds an RTSP URL purely on the server side using env var references for credentials.
 * Never send this URL to the browser or store raw passwords in API responses.
 */
export function buildServerSideRtspUrl(params: {
  host: string;
  rtspPort: number;
  usernameEnvKey: string;
  passwordEnvKey: string;
  channelNumber: number;
  rtspPathTemplate: string;
}): string | null {
  const username = process.env[params.usernameEnvKey];
  const password = process.env[params.passwordEnvKey];
  if (!username || !password) {
    return null;
  }

  const path = params.rtspPathTemplate.replace('{channel}', String(params.channelNumber));
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `rtsp://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${params.host}:${params.rtspPort}${normalizedPath}`;
}

/**
 * Pushes updated camera/NVR source configuration to MediaMTX's private control API.
 * Fails gracefully if MediaMTX is not running in local/test environments.
 */
export async function syncCameraPathToMediaMTX(cameraId: string): Promise<{ synced: boolean; reason?: string }> {
  const camera = await prisma.camera.findUnique({
    where: { id: cameraId },
    include: { nvr: true },
  });
  if (!camera) {
    return { synced: false, reason: 'Camera not found' };
  }

  const rtspUrl = buildServerSideRtspUrl({
    host: camera.nvr.host,
    rtspPort: camera.nvr.rtspPort,
    usernameEnvKey: camera.nvr.usernameEnvKey,
    passwordEnvKey: camera.nvr.passwordEnvKey,
    channelNumber: camera.channelNumber,
    rtspPathTemplate: camera.rtspPathTemplate,
  });

  if (!rtspUrl) {
    return {
      synced: false,
      reason: `Missing server environment credentials (${camera.nvr.usernameEnvKey} / ${camera.nvr.passwordEnvKey})`,
    };
  }

  try {
    const response = await fetch(
      `${env.MEDIAMTX_API_URL}/v3/config/paths/patch/${encodeURIComponent(camera.streamIdentifier)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: camera.isEnabled ? rtspUrl : 'publisher',
          rtspTransport: camera.nvr.rtspTransport,
          sourceOnDemand: true,
        }),
        signal: AbortSignal.timeout(3000),
      },
    );

    if (!response.ok) {
      return { synced: false, reason: `MediaMTX returned HTTP ${response.status}` };
    }
    return { synced: true };
  } catch (err) {
    return {
      synced: false,
      reason: err instanceof Error ? err.message : 'MediaMTX unreachable',
    };
  }
}

/**
 * Queries MediaMTX private API for active path states and updates Camera.status in PostgreSQL.
 */
export async function refreshCameraStatusesFromMediaMTX(): Promise<{
  reachable: boolean;
  updatedCount: number;
}> {
  try {
    const response = await fetch(`${env.MEDIAMTX_API_URL}/v3/paths/list`, {
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) {
      return { reachable: false, updatedCount: 0 };
    }

    const data = (await response.json()) as MediaMTXPathsResponse;
    const pathMap = new Map<string, boolean>();
    for (const item of data.items ?? []) {
      pathMap.set(item.name, Boolean(item.ready));
    }

    const cameras = await prisma.camera.findMany({ select: { id: true, streamIdentifier: true, isEnabled: true } });
    const now = new Date();
    let updatedCount = 0;

    for (const cam of cameras) {
      const isReady = pathMap.get(cam.streamIdentifier);
      let nextStatus: CameraStatus = CameraStatus.UNKNOWN;
      if (!cam.isEnabled) {
        nextStatus = CameraStatus.OFFLINE;
      } else if (isReady === true) {
        nextStatus = CameraStatus.ONLINE;
      } else if (isReady === false) {
        nextStatus = CameraStatus.OFFLINE;
      }

      await prisma.camera.update({
        where: { id: cam.id },
        data: { status: nextStatus, lastCheckedAt: now },
      });
      updatedCount += 1;
    }

    return { reachable: true, updatedCount };
  } catch {
    return { reachable: false, updatedCount: 0 };
  }
}
