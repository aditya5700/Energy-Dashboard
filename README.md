# Energy Dashboard

An admin web app for monitoring solar generation, consumption and grid export per site, with high-consumption alerts, user management and a live health indicator.

| Layer | Technology |
|---|---|
| Frontend | Angular 21 (standalone components, signals, RxJS), Chart.js |
| Backend | Node.js, Express 5, JWT authentication |
| Database | PostgreSQL (users, roles) |
| External data | [Open-Meteo](https://open-meteo.com) weather API (free, no key) |

## About the data

There is no real meter data in this project, and the UI says so.

- **Generation is modelled from real weather.** For each site's latitude and longitude, Open-Meteo gives the daily solar radiation. Generation = radiation (kWh/m²) × installed kWp × 0.75 performance ratio.
- **Consumption is synthetic.** A base load per site, 10% higher on weekends, plus cooling load on days hotter than 24 °C, plus small stable noise (the same site and date always give the same number).
- **Export** = the daily surplus: `max(generation − consumption, 0)`.
- **Three demo sites**, all generic: a 7 kWp residential rooftop (Mumbai), a 20 kWp small commercial unit (Pune) and a 12 kWp agricultural pumping site (Jaipur). They are defined in `backend/src/sites.js`.
- **Real seasonal shape.** Because generation follows real weather, the year view shows the actual monsoon dip (July generation is about half of April and May).

## Run it

Requires Node 20 or newer.

```bash
# terminal 1: PostgreSQL on localhost:5432 (no install, no admin rights; data in backend/.pgdata)
cd backend
npm install
npm run db:local
# or, if you have Docker: docker compose up -d   (from the project root)

# terminal 2: API on http://localhost:3000
cd backend
npm start

# terminal 3: UI on http://localhost:4200 (proxies /api to the backend)
cd frontend
npm install
npm start
```

On first start the API creates the tables and, because the users table is empty, the first admin from `ADMIN_USER` / `ADMIN_PASSWORD` (defaults `admin` / `admin123`, for local demos only). Admins add everyone else from the **Users** page.

**Demo sign-in on this machine:** `aditya.yadav.2` / `admin123` (the first admin, renamed in the database). On a fresh database the defaults above apply instead. Change the password and set `JWT_SECRET` for anything beyond a local demo.

### Roles

| | Admin | Viewer |
|---|---|---|
| Sign in, see the dashboard, switch site and period | yes | yes |
| See and edit the alert threshold, refresh alerts | yes | yes |
| See the health pill | yes | yes |
| Open the **Users** page, list and add users | yes | no (page hidden, API returns 403) |

### What PostgreSQL stores

One table, `users` (`backend/src/db/schema.sql`): `id`, `username` (unique, lowercase, 3–32 characters), `password_hash` (salted scrypt, never the password), `role` (`admin` or `viewer`) and `created_at`. Nothing else is stored in the database: energy figures are computed from weather on request, sites are defined in `backend/src/sites.js`, and sessions are stateless JWTs kept in the browser.

Settings (environment variables): `DATABASE_URL`, `JWT_SECRET`, `PORT`, `ADMIN_USER`, `ADMIN_PASSWORD`, `CORS_ORIGINS`, `CACHE_TTL_MS`, `UPSTREAM_TIMEOUT_MS`. See `backend/src/config.js`.

Tests:

```bash
cd backend  && npm test    # 33 tests, no network or database needed
cd frontend && npm test    # 7 tests (route guards, auth interceptor)
```

Refresh the offline weather snapshot with `cd backend && npm run snapshot`. Inspect the database (version, tables, users) with `cd backend && npm run db:check`.

## Pages

| Page | Who | What it shows |
|---|---|---|
| `/login` | everyone | Sign in |
| `/dashboard` | any signed-in user | Site, view (last 7 days, month, year), summary tiles (average consumption, generation, export, self-consumption), trend chart, daily min/max, high-consumption alerts with an editable threshold |
| `/users` | admins only | List users, add a user (username, password, role) |

The header on every signed-in page has a health pill driven by `/api/health` (green, amber or red, click for details).

## How it works

```
Angular UI ──/api──▶ Express API ──▶ weatherProvider ──▶ Open-Meteo (live)
                         │                  ├─ in-memory cache (30 min)
                         │                  └─ data/snapshot.json (offline fallback)
                         ├─ userStore ──▶ PostgreSQL (users: scrypt-hashed passwords, roles)
                         └─ energyModel: generation, consumption, export, averages, min/max, alerts
```

### API

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /api/health` | none | Readiness: weather service, database, snapshot, last data source. Status `ok`, `degraded` (HTTP 200) or `down` (503). |
| `GET /api/health/live` | none | Liveness only: the process is up |
| `POST /api/auth/login` | none | Returns a JWT (8 hours) carrying the user's role |
| `GET /api/users` | admin | List users |
| `POST /api/users` | admin | Add a user: username (3–32 chars), password (8–128 chars), role `admin` or `viewer` |
| `GET /api/sites` | signed in | Sites with capacity and default alert threshold |
| `GET /api/sites/:id/energy?period=week\|month\|year&month=YYYY-MM&year=YYYY` | signed in | Chart series, summary, covered date range, data source |
| `GET /api/alerts?siteId=&threshold=&period=&month=&year=` | signed in | Days above the threshold, with severity |

Errors are JSON `{ "error": "..." }`: 400 bad input, 401 not signed in, 403 wrong role, 404 unknown site, 409 username taken, 503 weather or database unavailable.

### Calculations (`backend/src/services/energyModel.js`)

- **Average** = total ÷ number of days that have data. **Daily min/max** = the lowest and highest single day, with its date.
- **Self-consumption** = share of generation used on site, summing `min(generation, consumption)` per day.
- **Alert** = a day with consumption above the threshold. **Critical** if above 125% of it, otherwise **warning**.
- **Year view** is summed into 12 months for the chart. The summary still comes from the daily rows.

### Folder layout

```
backend/
  server.js                  start-up: database, first admin, listen
  src/app.js                 builds the Express app and mounts routes
  src/config.js              settings from environment variables
  src/sites.js               the three demo sites
  src/routes/                health, auth, users, sites, alerts
  src/middleware/            requireAuth / requireRole, error handling
  src/services/              energyModel, energyService, weatherProvider, userStore, userService, passwords
  src/lib/                   dates, date-range rules, HttpError
  src/db/                    connection pool, schema.sql
  data/snapshot.json         saved real weather for offline fallback
  scripts/                   local-db.js (embedded Postgres), snapshot.js
  test/                      backend tests
frontend/src/app/
  core/                      API client, auth session, guards, interceptor, health polling, types
  layout/shell               sidebar and header
  features/                  login, dashboard, users
  shared/                    chart, health indicator
```

### Design decisions

- **Partial periods are explicit.** Today's weather is incomplete, so a period ends at yesterday. The API returns both the requested range and the range covered, and the UI says "data runs through 22 Dec".
- **The data source is always visible** (live, cached or offline snapshot). If Open-Meteo is unreachable the app falls back to the snapshot instead of failing.
- **Health is split in two.** `/live` says the process is up. `/` says whether the app can do its job, and reports `degraded` when something is down but the app still works.
- **Weather provider and user store are injected**, so API tests run with no network and no database.
- **Passwords** use salted scrypt. Login takes the same time and returns the same message for an unknown user and a wrong password. The database also enforces username and role rules, so a bug in the API cannot write bad rows.
- **Roles are enforced on the server.** The UI hides the Users page from viewers, but the API returns 403 regardless.
- **Daily netting overstates export.** Real export is measured per interval. Daily generation minus consumption hides the fact that evening load cannot use midday surplus.

## Known limits and next steps

- No real meter or inverter data. Next: ingest inverter readings, validate them, store as a time series, aggregate to daily tables.
- Sites are defined in code and every user sees every site. Next: a sites table and per-user site access.
- Users cannot be disabled, deleted or change their password. There are no refresh tokens, and the schema is applied by a single SQL file instead of a migration tool.
- The cache is in memory, so it resets on restart. Next: Redis or a Postgres table.
- Alerts are computed on request. Next: a background job, notifications, per-site thresholds stored server-side, anomaly detection against each site's own baseline.
- Frontend tests cover the guards and interceptor only. Next: Playwright journeys for login, period switching and alerts.
- Forecasting generation from the weather forecast is a natural extension of the same provider.
