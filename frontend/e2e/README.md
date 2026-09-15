# End-to-end tests

Playwright specs that drive the real app (real backend, real Postgres) through
a full browser, instead of mocking API responses. They run against a stack you
start manually — Playwright's `webServer` autostart isn't used, so the same
disposable database can be inspected between runs and isn't tied to one
process's lifecycle.

## One-time setup

Create a disposable database (never the `businessos` dev database, never the
`businessos_test` database pytest uses) and migrate it:

```bash
# from backend/, with a superuser that can create databases
python -c "
import psycopg
conn = psycopg.connect('postgresql://postgres:postgres@localhost:5432/postgres', autocommit=True)
cur = conn.cursor()
cur.execute(\"SELECT 1 FROM pg_database WHERE datname='businessos_e2e'\")
if cur.fetchone():
    cur.execute('DROP DATABASE businessos_e2e')
cur.execute('CREATE DATABASE businessos_e2e OWNER businessos')
"

DATABASE_URL="postgresql+psycopg://businessos:businessos@localhost:5432/businessos_e2e" \
  python -m alembic upgrade head
DATABASE_URL="postgresql+psycopg://businessos:businessos@localhost:5432/businessos_e2e" \
  python -m scripts.seed_rbac
```

Install Playwright's browser once: `npx playwright install chromium` (run from `frontend/`).

## Running

Start an isolated backend (own port, own database, redis not required —
health check reports it "unavailable" but nothing on this workflow needs it):

```bash
# from backend/
DATABASE_URL="postgresql+psycopg://businessos:businessos@localhost:5432/businessos_e2e" \
CORS_ORIGINS='["http://localhost:5174","http://127.0.0.1:5174"]' \
RATE_LIMIT_LOGIN="1000/minute" \
  python -m uvicorn app.main:app --host 0.0.0.0 --port 8010
```

Start an isolated frontend dev server pointed at it:

```bash
# from frontend/
VITE_API_URL="http://localhost:8010" npx vite --port 5174 --strictPort --host localhost
```

Run the spec:

```bash
# from frontend/
npm run e2e
```

Both processes and the frontend origin must agree on the same host spelling
(`localhost`, not a mix of `localhost`/`127.0.0.1`) — the backend's CORS check
treats them as different origins otherwise.

## Isolation

Every run registers a brand-new business (unique email per run), so every
financial and count assertion in the spec can use exact expected values
instead of a mutable baseline — a fresh tenant always starts at exactly zero
revenue/orders/customers regardless of what other runs or tenants already
exist in the same disposable database. Nothing here touches the `businessos`
dev database or the `businessos_test` database pytest owns.
