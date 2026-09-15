# Deploying a FlowDesk demo

## Recommended setup: Render

Render fits this repo with the least friction: native Docker web-service
support (uses `backend/Dockerfile` and `frontend/Dockerfile` as-is), a
managed Postgres add-on, free/low-cost tier, and setup is entirely
dashboard/GitHub-connection based — no local CLI auth or API token required
to get the first deploy live.

Redis is **not required**: rate limiting uses an in-memory limiter, not
Redis, and nothing on the core workflow (auth, orders, invoices, payments,
dashboard) touches it. Skip provisioning it for the demo.

### 1. Database
Create a Render **Postgres** instance. Note its internal connection string.

### 2. Backend — Web Service
- Root directory: `backend`
- Runtime: Docker (uses `backend/Dockerfile` as-is, no changes needed)
- Environment variables (see `backend/.env.example` for the full set):
  - `DATABASE_URL` = the Postgres instance's connection string, with the
    `postgresql+psycopg://` scheme (Render gives you a plain
    `postgresql://` URL — prepend `+psycopg`)
  - `SECRET_KEY` = a long random string (**do not reuse the dev value**)
  - `ENVIRONMENT` = `production`
  - `DEBUG` = `false`
  - `CORS_ORIGINS` = `["https://<your-frontend-domain>"]` — must be the
    exact deployed frontend origin(s), JSON array syntax
  - `RATE_LIMIT_LOGIN` = `10/minute` (or leave default)
- After the first deploy, run migrations once against that database:
  `alembic upgrade head` (Render's shell tab, or a one-off job) — then seed
  RBAC: `python -m scripts.seed_rbac`
- Health check path: `/api/health`

### 3. Frontend — Web Service (Docker) or Static Site
Two options; Docker is simplest since `frontend/Dockerfile` already handles
the SPA fallback via nginx:
- Root directory: `frontend`
- Runtime: Docker (uses `frontend/Dockerfile`)
- Build argument: `VITE_API_URL` = the backend service's public URL
  (e.g. `https://flowdesk-api.onrender.com`) — **this is baked in at build
  time**, not read at runtime, so it must be set before the image builds and
  changed (→ rebuild) if the backend URL ever changes.
- If deploying as a static site instead, run `npm run build` with
  `VITE_API_URL` set in the build environment, publish `frontend/dist`, and
  add a rewrite rule (`/*` → `/index.html`) for deep-link refresh support —
  most static hosts (Render Static Sites included) do this via one
  dashboard field, not a code change.

### 4. After both are live
- Update the backend's `CORS_ORIGINS` to the frontend's actual final URL
  (there's a chicken-and-egg step here: the frontend URL isn't known until
  its own service is created) and redeploy the backend.
- Confirm `GET <backend-url>/api/health` returns `{"success":true,...}`.
- Register a test account through the UI and run through the core workflow.

## What's intentionally NOT set up today
- Custom domain / DNS
- CDN or edge caching
- Autoscaling, uptime alerting, log aggregation
- CI/CD auto-deploy on push (this repo's `.github/workflows/ci.yml` runs
  tests only, not deploys)
- Redis-backed rate limiting, background workers, file storage — none are
  required by the current codebase

A deployment done today under this plan is a **working demo**, not a
production-hardened release — see the handover notes for the exact list of
what that excludes.
