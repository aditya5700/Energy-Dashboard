# Energy Dashboard

A multi-tenant web app for monitoring solar generation, consumption and grid export per site, with stored high-consumption alerts raised by a background worker, user management and a live health indicator.

| Layer | Technology |
|---|---|
| Frontend | Angular 21 (standalone components, signals, RxJS), Chart.js |
| Backend | Node.js, Express 5, JWT access tokens + rotating refresh tokens |
| Database | PostgreSQL 17/18 (tenants, users, sites, refresh tokens, alert events), versioned SQL migrations |
| Background job | Node worker process, PostgreSQL advisory lock |
| External data | [Open-Meteo](https://open-meteo.com) weather API (free, no key) |
| CI/CD, containers | GitHub Actions, Docker (API, UI on nginx, worker), `docker compose` |

## About the data

There is no real meter data in this project, and the UI says so.

- **Generation is modelled from real weather.** For each site's latitude and longitude, Open-Meteo gives the daily solar radiation. Generation = radiation (kWh/m²) × installed kWp × 0.75 performance ratio.
- **Consumption is synthetic.** A base load per site, 10% higher on weekends, plus cooling load on days hotter than 24 °C, plus small stable noise (the same site and date always give the same number).
- **Export** = the daily surplus: `max(generation − consumption, 0)`.
- **Demo sites** are generic: for the default tenant a 7 kWp residential rooftop (Mumbai), a 20 kWp small commercial unit (Pune) and a 12 kWp agricultural pumping site (Jaipur); a second tenant has two more. They live in the `sites` table and are seeded from `backend/src/seed/demoData.js`.
- **Real seasonal shape.** Because generation follows real weather, the year view shows the actual monsoon dip.

## Run it

Requires Node 20 or newer (CI uses 24).

```bash
# terminal 1: PostgreSQL on localhost:5432 (no install, no admin rights; data in backend/.pgdata)
cd backend && npm install && npm run db:local

# terminal 2: API on http://localhost:3000 (applies migrations, creates the first admin and demo sites)
cd backend && npm start

# terminal 3: background alert worker (checks every site against its threshold, hourly by default)
cd backend && npm run worker          # ALERT_INTERVAL_MS=120000 for a 2-minute demo cadence

# terminal 4: UI on http://localhost:4200 (proxies /api to the backend)
cd frontend && npm install && npm start
```

Or the whole stack in containers: `docker compose up --build`, then open http://localhost:8080 (Docker is not installed on the author's laptop; CI builds and smoke-tests this on every push).

**Demo sign-in (local only):** the first admin comes from `ADMIN_USER` / `ADMIN_PASSWORD` (defaults `admin` / `admin123`) in the default tenant **Demo Energy Co**. Run `npm run seed:demo` in `backend/` to also create a second tenant, **Sunrise Facilities** (`sunrise.admin` / `Sunrise-2026!`), which is how you show that one customer cannot see another's data. Add your own tenants with `npm run tenant:create -- <slug> "<Name>" <admin> <password>`. These credentials are for demos only: set `JWT_SECRET` and real passwords for anything else. In production mode (`NODE_ENV=production`) the API refuses to start without `JWT_SECRET`.

### Tenants and roles

A **tenant** is one customer organisation. Users and sites belong to exactly one tenant and a tenant never sees another's data. Within a tenant there are two roles:

| | Admin | Viewer |
|---|---|---|
| Sign in, see the dashboard, switch site and period | yes | yes |
| See the alert bell and stored alerts, try a threshold on screen | yes | yes |
| Save a site's alert threshold, **Run check now** | yes | no (403) |
| Open the **Users** page, list and add users | yes | no (page hidden, API returns 403) |

### What PostgreSQL stores

| Table | Holds |
|---|---|
| `tenants` | one row per customer organisation |
| `users` | username (globally unique), scrypt password hash, role, tenant, when they last opened the alert panel |
| `sites` | per tenant: name, city, coordinates, kWp, base load, cooling factor, alert threshold |
| `refresh_tokens` | SHA-256 hash of each refresh token, its family, used/revoked/expiry times (never the token itself) |
| `alert_events` | one row per site per day above the threshold, with the threshold in force at the time |
| `schema_migrations` | which migration files have been applied |

Energy figures are not stored: they are computed from weather on request.

Settings (environment variables): `DATABASE_URL`, `JWT_SECRET`, `PORT`, `ADMIN_USER`, `ADMIN_PASSWORD`, `CORS_ORIGINS`, `COOKIE_SECURE`, `ACCESS_TOKEN_TTL_SECONDS`, `REFRESH_TTL_MS`, `ALERT_INTERVAL_MS`, `LOG_LEVEL`, `CACHE_TTL_MS`, `UPSTREAM_TIMEOUT_MS`. See `backend/src/config.js`.

### Tests

```bash
cd backend  && npm test         # unit + integration (starts a throwaway PostgreSQL, no setup needed)
cd backend  && npm run test:unit # unit only, no database
cd frontend && npm test         # route guards, token interceptor (refresh and retry), alert bell
```

Integration tests run the real Express app against a real PostgreSQL, one fresh database per test file. They cover tenant isolation (cross-tenant reads return 404), refresh-token rotation and theft detection, the CSRF header, role checks, health states, the alert worker and its lock. In CI the same suite runs against a PostgreSQL service container.

Other scripts in `backend/`: `npm run snapshot` refreshes the offline weather snapshot, `npm run db:check` inspects the database, `npm run seed:demo` and `npm run tenant:create` as above.

## Pages

| Page | Who | What it shows |
|---|---|---|
| `/login` | everyone | Sign in |
| `/dashboard` | any signed-in user | Site, view (last 7 days, month, year), summary tiles, trend chart, daily min/max, on-screen alerts with an editable threshold (admins can save it as the site's level) |
| `/users` | admins only | List users, add a user |

The header on every signed-in page shows the tenant name, an **alert bell** (unread count, click for a list with site, day, consumption against threshold and severity; admins get **Run check now**) and a **health pill** driven by `/api/health`.

## How it works

```
Angular UI ──/api──▶ Express API ──▶ weatherProvider ──▶ Open-Meteo (live)
   (access token        │                  ├─ in-memory cache (30 min)
    in memory;          │                  └─ data/snapshot.json (offline fallback)
    refresh cookie)     ├─ stores ──▶ PostgreSQL (tenants, users, sites, refresh tokens, alert events)
                        └─ energyModel: generation, consumption, export, averages, min/max, alerts

Alert worker (separate process) ──▶ same stores + provider ──▶ writes alert_events
```

### Sessions

- **Access token**: JWT (HS256, 15 minutes) carrying user, tenant and role. Kept in the browser's memory only, never in localStorage.
- **Refresh token**: random, 7 days, in an `httpOnly`, `SameSite=Strict` cookie scoped to `/api/auth`. Only its SHA-256 hash is stored. It is **single-use**: every refresh returns a new one in the same family.
- **Reuse detection**: if an already-used refresh token is presented again after a short grace period (two tabs racing look the same for a few seconds), the whole family is revoked and everyone on it must sign in again.
- **CSRF**: refresh and logout require a custom `X-Requested-With` header, which a cross-site form cannot send; the cookie is also `SameSite=Strict`.
- On page load the UI calls refresh once to restore the session. If an API call gets a 401 (token expired), the UI refreshes once, shares that one refresh between concurrent requests, and retries.

### Multi-tenancy

- The tenant id comes **only from the signed token**, never from a URL or request body (a `tenantId` in a body is ignored).
- Every store query for tenant data takes the tenant id and puts it in the `WHERE` clause.
- Another tenant's resource returns **404**, not 403, so ids cannot be probed.
- Design chosen: shared tables with a `tenant_id` column. Next steps when needed: PostgreSQL row-level security as a second safety net, or schema/database per tenant for customers with strict isolation needs.

### API

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /api/health` | none | Readiness: weather service, database, snapshot, last data source. `ok`, `degraded` (HTTP 200) or `down` (503, only when no weather source at all) |
| `GET /api/health/live` | none | Liveness only |
| `POST /api/auth/login` | none | Access token in the body, refresh token in the cookie |
| `POST /api/auth/refresh` | cookie + CSRF header | Rotate the refresh token, new access token |
| `POST /api/auth/logout` | cookie + CSRF header | Revoke the session |
| `GET /api/users`, `POST /api/users` | admin | List / add users in the caller's tenant |
| `GET /api/sites` | signed in | The tenant's sites |
| `PATCH /api/sites/:id` | admin | Set the site's alert threshold |
| `GET /api/sites/:id/energy?period=week\|month\|year&month=YYYY-MM&year=YYYY` | signed in | Series, summary, covered range, data source |
| `GET /api/alerts?siteId=&threshold=&period=&month=&year=` | signed in | On-screen: days above a threshold, calculated now |
| `GET /api/alerts/events` | signed in | Stored alerts plus this user's unread count |
| `POST /api/alerts/events/seen` | signed in | Mark alerts as seen (per user) |
| `POST /api/alerts/run` | admin | Run the alert check now for the tenant's sites |

Errors are JSON `{ "error": "..." }`: 400 bad input, 401 not signed in, 403 wrong role or missing CSRF header, 404 unknown (or other tenant's) resource, 409 duplicate, 503 weather or database unavailable.

### Background alerts

`npm run worker` evaluates every site of every tenant (last 7 complete days) against its threshold, using the same rule as the on-screen alerts, and writes an `alert_events` row per site per day (`UNIQUE (site_id, event_date)`, so re-runs never duplicate; if the day is already recorded it is refreshed). One site failing is logged and skipped. A PostgreSQL advisory lock means a second worker, or an overlapping run, skips instead of double-processing. An event shows the numbers and threshold from the most recent check that flagged that day, and events are never deleted when a later check stops flagging a day (a "resolved" state is a next step). "Unread" is per user: an alert is unread if it was created after the user last opened the panel.

### Observability

Structured JSON logs (one object per line, level via `LOG_LEVEL`), a request id on every request (`X-Request-Id`, reused if a safe one is sent), one access-log line per request with status, duration, user and tenant (no query strings, health checks skipped), and error details with stack traces only in server logs, never in responses.

### Calculations (`backend/src/services/energyModel.js`)

- **Average** = total ÷ days with data. **Daily min/max** = lowest and highest single day, with date.
- **Self-consumption** = share of generation used on site, summing `min(generation, consumption)` per day.
- **Alert** = a day with consumption above the threshold. **Critical** above 125% of it, otherwise **warning**.
- **Year view** is summed into 12 months for the chart. The summary still comes from daily rows.

### Folder layout

```
backend/
  server.js, worker.js        entry points: API and background worker
  src/app.js                  Express app and routes
  src/config.js               settings from environment variables
  src/logger.js               structured JSON logger
  src/bootstrap.js            first admin, demo sites, purge expired tokens
  src/worker.js               alert worker (timer + advisory lock)
  src/routes/                 health, auth, users, sites, alerts
  src/middleware/             auth, CSRF header, request logging, errors
  src/services/               stores (all SQL), sessionService, alertService, energyModel/Service, weatherProvider, passwords, userService
  src/db/                     pool, migrate.js, migrations/*.sql
  src/seed/demoData.js        demo tenants and sites
  data/snapshot.json          saved real weather for offline fallback
  scripts/                    local-db, test runner, snapshot, db-check, seed-demo, create-tenant
  test/unit, test/integration
frontend/src/app/
  core/                       API client, auth session, guards, interceptor, health and alert services
  layout/shell                sidebar, tenant name, bell, health pill
  features/                   login, dashboard, users
  shared/                     chart, health indicator, alert bell
backend/Dockerfile, frontend/Dockerfile + nginx.conf, docker-compose.yml, .github/workflows/ci.yml
```

### Design decisions

- **Partial periods are explicit.** Today's weather is incomplete, so a period ends at yesterday; the UI says "data runs through 22 Dec".
- **The data source is always visible** (live, cached or snapshot); if Open-Meteo is down the app falls back instead of failing.
- **Health is split in two.** `/live` says the process is up; `/` says whether it can do its job. A database outage shows as `degraded` because already-signed-in users can still read weather-based data.
- **Stores, weather provider and logger are injected**, so tests use a real database but a fake weather source.
- **Raw parameterised SQL** through `pg`, with `CHECK` constraints in the schema, so a bug in the API cannot write a bad row.
- **Migrations** are numbered SQL files applied once each under an advisory lock, so two API instances starting together cannot race.
- **Passwords** use salted scrypt. Login takes the same time and returns the same message for an unknown user and a wrong password.
- **Roles are enforced on the server**; the UI only hides what the API would refuse.
- **Daily netting overstates export.** Real export is measured per interval; daily generation minus consumption hides that evening load cannot use midday surplus.

## CI/CD

`.github/workflows/ci.yml` runs on every push and pull request: backend unit + integration tests against a PostgreSQL 17 service container; frontend tests and production build; then the **containers** job builds all images, brings up the full stack with `docker compose`, and smoke-tests it through nginx (UI served, health, sign-in, refresh cookie, tenant data, and alerts end to end, plus a check that the worker ran). Deployment is not automated. Next: publish images to a registry and deploy from the pipeline.

## Known limits and next steps

- No real meter or inverter data. Next: ingest inverter readings with per-site API keys, validate, store as a time series, aggregate to daily tables.
- Alerts are rule-based on synthetic consumption. Next: notifications (email/webhook), anomaly detection against each site's own baseline, a "resolved" state.
- Users cannot be disabled, deleted or change their password; no per-user site access inside a tenant; no rate limiting on login yet; no audit log.
- The weather cache is in memory and resets on restart. Next: a Postgres table or Redis.
- Frontend tests cover the guards, interceptor and alert bell; no browser end-to-end tests yet. Next: Playwright journeys.
- Not done: TypeScript on the backend, infrastructure as code (Terraform) and cloud deployment.
