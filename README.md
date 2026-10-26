# VoyageHub Frontend

Standalone Lead Exchange web application. This repository is independent from Aviat CRM.

## Requirements

- Node.js 20 or newer

## Run locally

Start the backend in another terminal first (`npm install` and `npm run dev` in `VoyageHub/backend`), then run:

```powershell
npm install
npm run dev
```

Vite serves the app at `http://localhost:5173` and proxies `/api` to the backend on port 4000.

Routes are `/register`, `/login`, `/workspace/agency/overview`, `/workspace/dmc/overview`, `/workspace/hotelier/overview`, and the promoted-admin route `/workspace/admin/verification`. Registration and login create real accounts through the backend and use an HttpOnly session cookie. Workspaces require an authenticated session.

## Build

```powershell
npm run build
```

## Secret Safety

Production responses must include the headers in `public/_headers`. Netlify and Cloudflare Pages can consume that file; configure equivalent response headers in other hosts, CDNs or reverse proxies, including error pages. Vite preview sets the same headers but is not a production server. Route `/api` to the backend on the same public origin; otherwise update the narrowly scoped `connect-src` policy for the actual API origin. API CORS alone does not configure the static host.

Rotate any previously hardcoded secrets immediately; deleting source does not erase Git history or deployed bundles. Configure only the optional public CRM API base URL shown in `.env.example`. Vite's automatic environment exposure is disabled; the build explicitly allows only `VITE_AVIAT_CRM_API_BASE_URL`, rejecting credentials, query parameters and fragments in that URL. Never expose backend secrets through `VITE_`, `NEXT_PUBLIC_` or `REACT_APP_` variables, build-time definitions, or source code.

No Supabase or Stripe keys are currently used. A future Supabase anon key is browser-safe only after RLS and appropriate policies are verified on every exposed table; service-role keys must never reach the frontend. Only a Stripe publishable key may be public. Keep provider credentials, OAuth client secrets, JWT signing keys, database URLs and encryption keys in server-side environment variables.

Identity, organizations, marketplace requests, targeted seller inboxes, DMC package offers, hotel room quotes, awards, notifications, per-date hotel inventory, seller profile changes, matched agency-seller conversations and notification-outbox delivery state persist in PostgreSQL. Registration requires email verification; password recovery uses expiring, single-use links and revokes existing sessions. TOTP MFA uses one-use recovery codes, is mandatory for platform administrators, and can be managed from Security. Platform admins can inspect and requeue blocked/dead-letter entries. Agencies can search a paginated directory of manually verified sellers; the directory does not invent ratings or contact data. Seller profile edits are audited, withdraw active offers and require fresh manual verification. Actual email delivery remains blocked until a provider is configured. Verified booking confirmation, guest-data release and external integrations are not implemented yet.