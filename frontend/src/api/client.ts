import { InteractionRequiredAuthError } from '@azure/msal-browser';
import { apiTokenRequest, msalInstance } from '../auth/msalConfig';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

export type UserRole = 'ADMIN' | 'EMPLOYEE';
export type CameraStatus = 'ONLINE' | 'OFFLINE' | 'UNKNOWN';

export interface UserSummary {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
}

export interface CameraInfo {
  id: string;
  propertyId?: string;
  name: string;
  channelNumber: number;
  streamType: string;
  streamIdentifier: string;
  rtspPathTemplate?: string;
  status: CameraStatus;
  isEnabled: boolean;
  lastCheckedAt: string | null;
}

export interface NvrSummary {
  id: string;
  name: string;
  model: string;
  host?: string;
  rtspPort?: number;
  httpPort?: number;
  usernameEnvKey?: string;
  passwordEnvKey?: string;
  rtspTransport?: 'tcp' | 'udp';
  isOnline: boolean;
  notes?: string | null;
}

export interface PropertyItem {
  id: string;
  code: string;
  name: string;
  location: string;
  description: string | null;
  isActive: boolean;
  nvr: NvrSummary | null;
  cameras: CameraInfo[];
}

export interface CameraSession {
  cameraId: string;
  cameraName: string;
  streamIdentifier: string;
  status: CameraStatus;
  webrtcWhepUrl: string;
  hlsUrl: string;
  expiresAt: string;
}

export interface AdminUserItem extends UserSummary {
  createdAt: string;
  permissions: Array<{
    propertyId: string;
    property: { id: string; code: string; name: string };
  }>;
}

export interface AuditLogItem {
  id: string;
  actorUserId: string | null;
  actorEmail: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  ipAddress: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: { id: string; displayName: string; email: string; role: UserRole } | null;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function getAccessToken(): Promise<string> {
  if (import.meta.env.DEV && import.meta.env.VITE_DEV_AUTH_BYPASS === 'true') {
    const devToken = sessionStorage.getItem('dev_auth_token');
    if (devToken) {
      return devToken;
    }
  }

  const accounts = msalInstance.getAllAccounts();
  if (accounts.length === 0) {
    throw new ApiError(401, 'NO_ACCOUNT', 'No signed-in Microsoft account');
  }

  const request = {
    ...apiTokenRequest,
    account: accounts[0],
  };

  try {
    const response = await msalInstance.acquireTokenSilent(request);
    return response.accessToken;
  } catch (err) {
    if (err instanceof InteractionRequiredAuthError) {
      await msalInstance.acquireTokenRedirect(request);
    }
    throw err;
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
  });

  if (!res.ok) {
    let code = 'API_ERROR';
    let message = `Request failed with status ${res.status}`;
    try {
      const body = (await res.json()) as { error?: { code?: string; message?: string } };
      if (body.error?.code) code = body.error.code;
      if (body.error?.message) message = body.error.message;
    } catch {
      // ignore non-JSON error bodies
    }
    throw new ApiError(res.status, code, message);
  }

  return (await res.json()) as T;
}

export const api = {
  getMe: () =>
    apiFetch<{
      user: UserSummary;
      authorizedProperties: Array<{ id: string; code: string; name: string }>;
    }>('/me'),

  getProperties: () => apiFetch<{ properties: PropertyItem[] }>('/properties'),

  getProperty: (id: string) => apiFetch<{ property: PropertyItem }>(`/properties/${id}`),

  createCameraSession: (cameraId: string) =>
    apiFetch<{ session: CameraSession }>(`/cameras/${cameraId}/session`, {
      method: 'POST',
    }),

  // Admin endpoints
  adminGetUsers: () => apiFetch<{ users: AdminUserItem[] }>('/admin/users'),

  adminCreateUser: (payload: {
    email: string;
    displayName: string;
    role: UserRole;
    isActive: boolean;
    propertyIds?: string[];
  }) =>
    apiFetch<{ user: AdminUserItem }>('/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateUserPermissions: (userId: string, propertyIds: string[]) =>
    apiFetch<{ userId: string }>(`/admin/users/${userId}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ propertyIds }),
    }),

  adminUpdateUserStatus: (userId: string, isActive: boolean) =>
    apiFetch<{ user: UserSummary }>(`/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),

  adminGetProperties: () => apiFetch<{ properties: PropertyItem[] }>('/admin/properties'),

  adminCreateProperty: (payload: {
    code: string;
    name: string;
    location: string;
    description?: string;
  }) =>
    apiFetch<{ property: PropertyItem }>('/admin/properties', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateProperty: (
    id: string,
    payload: { name?: string; location?: string; description?: string | null; isActive?: boolean },
  ) =>
    apiFetch<{ property: PropertyItem }>(`/admin/properties/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminUpdateNvr: (
    id: string,
    payload: {
      name?: string;
      model?: string;
      host?: string;
      rtspPort?: number;
      httpPort?: number;
      usernameEnvKey?: string;
      passwordEnvKey?: string;
      rtspTransport?: 'tcp' | 'udp';
      isOnline?: boolean;
      notes?: string | null;
    },
  ) =>
    apiFetch<{ nvr: NvrSummary }>(`/admin/nvrs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminUpdateCamera: (
    id: string,
    payload: {
      name?: string;
      channelNumber?: number;
      streamType?: 'main' | 'sub';
      rtspPathTemplate?: string;
      isEnabled?: boolean;
    },
  ) =>
    apiFetch<{ camera: CameraInfo }>(`/admin/cameras/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminRefreshCameraStatuses: () =>
    apiFetch<{ reachable: boolean; updatedCount: number }>('/admin/cameras/refresh-status', {
      method: 'POST',
    }),

  adminGetAuditLogs: (limit = 100, action?: string) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (action) params.set('action', action);
    return apiFetch<{ logs: AuditLogItem[] }>(`/admin/audit-logs?${params.toString()}`);
  },
};
