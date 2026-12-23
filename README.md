# Energy Dashboard

An admin web app for monitoring solar generation, consumption and grid export per site.

- **Frontend:** Angular 21 (standalone components, signals, RxJS), Chart.js
- **Backend:** Node.js, Express 5, JWT auth, PostgreSQL (users and roles)
- **Data:** generation is **modelled from real weather data** (Open-Meteo irradiance and temperature for each site's location). Consumption is a **synthetic load profile** (base load, weekend uplift, cooling load on hot days). There is no real meter data in this project, and the UI says so.

## Run it

Requires Node 20 or newer.

```bash
# terminal 1: PostgreSQL on localhost:5432 (no install, no admin rights; data in backend/.pgdata)
cd backend
npm install
npm run db:local
# or, if you have Docker: docker compose up -d   (from the project root)

# terminal 2: API on http://localhost:3000 (creates the tables and the first admin on first start)
cd backend
npm start

# terminal 3: UI on http://localhost:4200 (proxies /api to the backend)
cd frontend
npm install
npm start
```

The first admin is created only when the users table is empty: `admin` / `admin123` unless you set `ADMIN_USER` and `ADMIN_PASSWORD`. Other settings: `DATABASE_URL`, `JWT_SECRET`, `PORT`. Admins add everyone else from the **Users** page.

Tests: `cd backend && npm test` (32 tests, no network or database needed). Refresh the offline fallback data with `npm run snapshot`.

## How it works

```
Angular UI ──/api──▶ Express API ──▶ weatherProvider ──▶ Open-Meteo (live)
                         │                  ├─ cache (30 min)
                         │                  └─ snapshot.json (offline fallback)
                         ├─ userStore ──▶ PostgreSQL (users: scrypt-hashed passwords, roles)
                         └─ energyModel: generation, consumption, export, averages, min/max, alerts
```

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /api/health` | no | Readiness: weather service, database, snapshot, last data source. `ok`, `degraded` (200) or `down` (503). |
| `GET /api/health/live` | no | Liveness only |
| `POST /api/auth/login` | no | Returns a JWT (8 h) with the user's role |
| `GET /api/users`, `POST /api/users` | admin | List users; add a user (username, password of 8+ characters, role `admin` or `viewer`) |
| `GET /api/sites` | yes | Sites with capacity and default alert threshold |
| `GET /api/sites/:id/energy?period=week\|month\|year&month=YYYY-MM&year=YYYY` | yes | Series, summary (averages, totals, daily min/max, self-consumption), data source |
| `GET /api/alerts?siteId=&threshold=&period=` | yes | Days above the threshold, with severity |

### The calculations (`backend/src/services/energyModel.js`)

- **Generation** = irradiance (kWh/m², from MJ/m² ÷ 3.6) × installed kWp × 0.75 performance ratio
- **Consumption** = base load (× 1.1 on weekends) + cooling load per °C above 24 + small deterministic noise
- **Export** = max(generation − consumption, 0), per day
- **Averages** = sum ÷ number of days with data. **Min/max** = the lowest/highest single day, with its date.
- **Alert** = a day with consumption above the threshold. Critical if more than 125% of it.
- **Year view** is summed into 12 months for the chart; the summary is still computed from daily rows.

### Design decisions worth knowing

- **Partial periods are explicit.** Today's weather is incomplete, so a period ends at yesterday. The API returns both the requested range and the available range, and the UI says "data runs through 22 Dec".
- **Data source is always visible** (live, cached or offline snapshot), and `/api/health` drives a status pill in the UI. If Open-Meteo is down the app degrades to the snapshot instead of failing.
- **Weather provider is injectable**, so API tests run without the network.
- **Daily netting overstates export.** Real export is measured per interval (15 min or hourly). Daily generation minus consumption hides the fact that evening load cannot use midday surplus.

## Known limits and next steps

- No real meter or inverter data. Next: ingest inverter readings, validate them, store as a time series, aggregate to daily tables.
- Users are in PostgreSQL, but sites are still defined in code and every user sees every site. Next: a sites table, per-user site access, user disable/delete and password change, refresh tokens, migrations with a proper tool, a Redis cache.
- No frontend unit or E2E tests yet (the API has 26). Next: Playwright journeys for login, period switching and alerts.
- Alerts are computed on request. Next: background job, notifications, per-site thresholds stored server-side, anomaly detection against each site's own baseline.
- Forecasting generation from the weather forecast is a natural extension of the same provider.

## Demo script (about 8 minutes)

1. **Context (30 s).** An admin tracks solar generation, consumption and export per site. Data is modelled from real weather; say that up front.
2. **Health (30 s).** Point at the status pill, open it: API version, upstream latency, snapshot, last data source.
3. **Sign in** and show the month view: tiles, then the trend chart.
4. **Daily min/max** card. Walk one number: pick the maximum generation day and explain the formula.
5. **Year view.** Monthly bars show the seasonal shape (monsoon dip).
6. **Users.** Open Users, add a viewer. Say: stored in PostgreSQL, password salted and hashed with scrypt, viewers cannot open this page and the API returns 403 even if they call it directly.
7. **Change site.** Pune is a commercial load: larger array, larger load.
8. **Alerts.** The current month may have none (mild winter load). Lower the threshold to 15 and press Refresh alerts, and the warning and critical days appear. Say that is the real behaviour.
9. **Resilience.** Stop the backend: the pill turns red, "API unreachable". Start it again: it recovers within 30 seconds.
10. **One design decision and limits** (see above), then open questions.
