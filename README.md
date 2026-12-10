# Company CCTV Monitoring Web Application

Internal, production-oriented CCTV monitoring portal built with **React + Vite + Material UI**, **Node.js + Express + Prisma + PostgreSQL**, **Microsoft Entra ID (MSAL)**, and **MediaMTX** for secure Hikvision NVR RTSP-to-WebRTC/HLS streaming.

---

## Architecture Overview

- **5 Properties**, **5 Hikvision NVRs**, **10 IP Cameras** (2 per property).
- **Zero-trust video gateway**: NVRs are never exposed to the public internet. MediaMTX pulls RTSP streams from NVRs over your company's private site-to-site VPN (e.g., WireGuard/IPsec).
- **Authenticated streaming**: Browsers never receive RTSP URLs or NVR passwords. Clicking a camera requests `POST /api/cameras/:id/session`, which verifies Entra ID + PostgreSQL property permissions and issues a 5-minute signed JWT. MediaMTX validates every WebRTC/HLS playback request via `POST /api/internal/mediamtx/auth`.
- **Role-based access control (RBAC)**: Enforced exclusively on the Node.js backend (`ADMIN` vs `EMPLOYEE` with `UserPropertyPermission`).

```
company-cctv/
├── backend/              # Node.js + Express + Prisma + Vitest
├── frontend/             # React + Vite + Material UI + MSAL React
├── mediamtx/             # MediaMTX gateway config (RTSP -> WebRTC / HLS)
├── nginx/                # Reverse proxy (blocks /api/internal/, serves HTTPS)
├── docker-compose.yml    # PostgreSQL, Backend, Frontend, MediaMTX, Nginx
└── .env.example          # Environment configuration template
```

---

## 1. Microsoft Entra ID (Microsoft 365) Setup

Create **two separate App Registrations** in the [Microsoft Entra Admin Center](https://entra.microsoft.com):

### A. Backend API App Registration (`company-cctv-api`)
1. **Supported account types**: *Accounts in this organizational directory only (Single tenant)*.
2. Go to **Expose an API**:
   - Set Application ID URI: `api://<BACKEND_CLIENT_ID>`
   - Add a scope:
     - Scope name: `access_as_user`
     - Who can consent: *Admins and users*
3. Copy:
   - **Directory (tenant) ID** -> `AZURE_TENANT_ID`
   - **Application (client) ID** -> `AZURE_BACKEND_CLIENT_ID`
   - **Application ID URI** -> `AZURE_BACKEND_AUDIENCE`

### B. Frontend SPA App Registration (`company-cctv-web`)
1. **Supported account types**: *Accounts in this organizational directory only (Single tenant)*.
2. **Authentication** -> Add platform **Single-page application (SPA)**:
   - Redirect URI: `https://cctv.yourcompany.com` (and `http://localhost:5173` for local dev).
3. **API permissions** -> Add a permission -> **My APIs** -> select `company-cctv-api` -> check `access_as_user` -> Grant admin consent.
4. Copy:
   - **Application (client) ID** -> `VITE_AZURE_CLIENT_ID`
   - **Directory (tenant) ID** -> `VITE_AZURE_TENANT_ID`
   - Full scope -> `VITE_AZURE_API_SCOPE` (`api://<BACKEND_CLIENT_ID>/access_as_user`)

---

## 2. Hikvision NVR Configuration

On each of the 5 Hikvision NVRs:
1. Enable **RTSP** in *Configuration -> Network -> Advanced Settings -> Integration Protocol / Port* (default port `554`).
2. Create a dedicated **read-only / live-view operator account** on each NVR (do not use the NVR super-admin account if avoidable).
3. Configure **Sub-stream** (recommended for browser multi-view):
   - Codec: **H.264** (required for WebRTC compatibility; avoid H.265 for browser playback)
   - Resolution: 640×480 or 1280×720, 15–20 fps, CBR.
4. Default Hikvision RTSP path format:
   - Channel 1 sub-stream: `/Streaming/Channels/102`
   - Channel 2 sub-stream: `/Streaming/Channels/202`
   - Channel 1 main-stream: `/Streaming/Channels/101`
   - If a specific NVR model uses a different path, update `rtspPathTemplate` per camera in the **Admin Console -> Cameras** tab.
5. Connect each property NVR to the company server via **site-to-site VPN** (WireGuard/IPsec). **Never port-forward NVR port 554 or 80 to the public internet.**

---

## 3. Production Deployment (Docker Compose)

1. Copy `.env.example` to `.env` and fill in all required values:
   ```bash
   cp .env.example .env
   ```
   - Set strong values for `POSTGRES_PASSWORD` and `CAMERA_STREAM_SECRET` (e.g. `openssl rand -hex 32`).
   - Set `SEED_ADMIN_EMAIL` to your Microsoft 365 admin email.
   - Set `NVR_01_HOST`, `NVR_01_USER`, `NVR_01_PASS` through `NVR_05_*`.
2. Configure TLS certificates in `./nginx/certs/` (`fullchain.pem` and `privkey.pem`) and uncomment the HTTPS server block & HTTP->HTTPS redirect in `nginx/nginx.conf`.
3. Build and start all services:
   ```bash
   docker compose up -d --build
   ```
4. Run the initial database seed (creates the initial `ADMIN` user, 5 placeholder properties, 5 NVRs, and 10 cameras):
   ```bash
   docker compose exec backend npx prisma migrate deploy
   docker compose exec backend npm run prisma:seed
   ```
5. Sign in with your `SEED_ADMIN_EMAIL` Microsoft 365 account, rename the 5 placeholder properties in **Admin Console -> Properties & NVRs**, register employees, and assign property permissions.

---

## 4. Local Development & Testing

### Backend
```bash
cd backend
npm install
npx prisma generate
npm test
npm run build
```

### Frontend
```bash
cd frontend
npm install
npm run build
npm run dev
```

---

## 5. Security Checklist
- **Helmet & Strict CORS**: Configured in `backend/src/app.ts` using `CORS_ALLOWED_ORIGINS`.
- **Rate Limiting**: 120 req/min per IP on `/api`.
- **Zero-Trust Auth**: Every `/api/*` endpoint validates Entra ID JWT signature (JWKS), `tid`, `iss`, `aud`, `scp`, plus active `User` status in PostgreSQL.
- **Private Gateway**: MediaMTX API (`9997`) and `/api/internal/mediamtx/auth` are restricted to the internal Docker network and blocked at Nginx.
- **Audit Logging**: Logins, denied access attempts, camera stream sessions, permission updates, and property/NVR/camera changes are recorded in `audit_logs`.
