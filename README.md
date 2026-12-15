# VoyageHub Frontend

Standalone Lead Exchange web application. This repository is independent from Aviat CRM.

## Requirements

- Node.js 20 or newer

## Run locally

Start the backend in another terminal first (`npm install`, `npm run db:migrate`, optionally `npm run db:seed-demo`, then `npm run dev` in `VoyageHub_back`), then run:

```powershell
npm install
npm run dev
```

Vite serves the app at `http://localhost:5180` (port set by `VITE_DEV_PORT`) and proxies `/api` to the backend on port 4000.

### Configuration (`.env`, see `.env.example`)

| Variable | Default | Purpose |
|---|---|---|
| `VITE_DEV_PORT` | `5180` | Dev server port (avoids clashing with other Vite apps on 5173). Keep the backend's `APP_BASE_URL` in step. |
| `VITE_API_PROXY_TARGET` | `http://localhost:4000` | Backend the dev/preview server proxies `/api` to. |
| `VITE_API_BASE_URL` | `/api` | For a frontend deployed on another origin than the API: the API's public URL. The backend must then list this frontend's origin in `CORS_ALLOWED_ORIGINS`. |

### Resilience

- A render error on one screen shows a recovery panel instead of a blank page; a stale lazy-loaded chunk after a redeploy triggers one automatic reload.
- API calls time out (30 s, 3 min for uploads) with a clear message, network failures say the server cannot be reached, a stale CSRF token is refreshed and the call retried once, and a `401` inside a workspace returns to sign-in with a "session ended" notice.
- `/` opens the signed-in user's workspace (or sign-in); unknown paths show a not-found page.
- The connection indicator re-checks the API every minute and when the browser goes on/offline.
- Production builds split vendor libraries into separately cached chunks.

Routes are `/` (redirects to your workspace or sign-in), `/register`, `/login`, `/workspace/agency/overview`, `/workspace/dmc/overview`, `/workspace/hotelier/overview`, and the promoted-admin route `/workspace/admin/verification`. Registration and login create real accounts through the backend and use an HttpOnly session cookie. Workspaces require an authenticated session.

## Build

```powershell
npm run build
```

Identity, organizations, marketplace requests, targeted seller inboxes, DMC package offers, hotel room quotes, awards, notifications, per-date hotel inventory, seller profile changes, matched agency-seller conversations and notification-outbox delivery state persist in PostgreSQL. Registration requires email verification; password recovery uses expiring, single-use links and revokes existing sessions. TOTP MFA uses one-use recovery codes, is mandatory for platform administrators, and can be managed from Security. Platform admins can inspect and requeue blocked/dead-letter entries. Agencies can search a paginated directory of manually verified sellers; the directory does not invent ratings or contact data. Seller profile edits are audited, withdraw active offers and require fresh manual verification. Actual email delivery remains blocked until a provider is configured. Verified booking confirmation, guest-data release and external integrations are not implemented yet.