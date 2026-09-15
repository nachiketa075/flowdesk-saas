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
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`,
    `SMTP_FROM_NAME` — required for password-reset, user-invite, and
    Send Invoice emails to actually deliver. If `SMTP_HOST` is left blank
    while `ENVIRONMENT=production`, any send attempt fails loudly (500) rather
    than silently no-op'ing — so set these before demoing the Send Invoice
    feature. Any standard SMTP relay works (Gmail app password, SendGrid SMTP,
    Mailgun, SES SMTP); port `465` uses implicit TLS, anything else uses
    STARTTLS automatically.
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

## Demo data (optional, dev/demo only)

To populate a database with a realistic demo tenant — a jewellery business
with customers, suppliers, products, quotations, orders, invoices, payments,
expenses, and purchase orders spanning real lifecycle states — run, from
`backend/`, against a **local/dev/staging** database only:

```
python -m scripts.seed_demo_data
```

- Never runs automatically — no Dockerfile step, no startup hook calls it.
- Safe to re-run: it checks for the demo owner's email first and exits
  without changes if that business already exists (no duplicates).
- Creates every record through the same domain services the API uses
  (`OrderService`, `QuotationService`, `InvoiceService`, ...), so stock
  movements, numbering, audit logs, and status transitions all happen for
  real — nothing is hand-inserted.
- Prints the demo owner's login at the end. Override the identity with
  `DEMO_OWNER_EMAIL` / `DEMO_OWNER_PASSWORD` env vars; otherwise it falls
  back to a fixed local-only default (`owner@apexjewellery.demo`) that the
  script itself labels `[DEMO/DEV ONLY]` — never reuse it anywhere but a
  throwaway database.
- **Do not run this against a real customer's production database.**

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
