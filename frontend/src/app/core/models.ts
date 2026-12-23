export type Period = 'week' | 'month' | 'year';
export type DataSource = 'live' | 'cache' | 'snapshot';

export interface Site {
  id: number;
  name: string;
  city: string;
  kwp: number;
  defaultThresholdKwh: number;
}

export interface EnergyPoint {
  date: string;
  generationKwh: number;
  consumptionKwh: number;
  exportKwh: number;
}

export interface DayExtreme {
  value: number;
  date: string;
}

export interface EnergySummary {
  days: number;
  average: { consumptionKwh: number; generationKwh: number; exportKwh: number };
  total: { consumptionKwh: number; generationKwh: number; exportKwh: number };
  daily: {
    consumptionMin: DayExtreme | null;
    consumptionMax: DayExtreme | null;
    generationMin: DayExtreme | null;
    generationMax: DayExtreme | null;
  };
  selfConsumptionPct: number;
}

export interface EnergyResponse {
  site: Site;
  period: Period;
  range: {
    requested: { start: string; end: string };
    available: { start: string; end: string } | null;
  };
  granularity: 'day' | 'month';
  series: EnergyPoint[];
  summary: EnergySummary;
  meta: { source: DataSource; fetchedAt: string; note: string };
}

export interface EnergyAlert {
  date: string;
  consumptionKwh: number;
  thresholdKwh: number;
  excessKwh: number;
  severity: 'warning' | 'critical';
}

export interface AlertsResponse {
  siteId: number;
  thresholdKwh: number;
  daysChecked: number;
  count: number;
  alerts: EnergyAlert[];
}

export interface PeriodQuery {
  period: Period;
  month?: string;
  year?: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded' | 'down';
  version: string;
  uptimeSeconds: number;
  timestamp: string;
  checks: {
    weatherApi: { status: 'up' | 'down'; latencyMs: number; checkedAt: string; error?: string };
    database: { status: 'up' | 'down'; latencyMs: number; checkedAt: string; error?: string };
    snapshot: { available: boolean; generatedAt?: string };
    lastDataSource: DataSource | null;
  };
}

/** What the UI shows. 'unreachable' means the API itself did not answer. */
export type HealthState =
  | { status: 'checking' }
  | { status: 'unreachable'; checkedAt: Date }
  | { status: HealthResponse['status']; checkedAt: Date; detail: HealthResponse };

/** Returned by login and refresh. The refresh token is NOT here: it lives in an httpOnly cookie the page cannot read. */
export interface SessionResponse {
  accessToken: string;
  expiresIn: number;
  user: SessionUser;
}

export interface SessionUser {
  username: string;
  role: Role;
  tenant: { id: number; name: string };
}

export type Role = 'admin' | 'viewer';

export interface AppUser {
  id: number;
  username: string;
  role: Role;
  createdAt: string;
}

export interface NewUser {
  username: string;
  password: string;
  role: Role;
}

/** A stored alert, raised by the background worker or "Run check now". */
export interface AlertEvent {
  id: number;
  siteId: number;
  siteName: string;
  date: string;
  consumptionKwh: number;
  thresholdKwh: number;
  excessKwh: number;
  severity: 'warning' | 'critical';
  createdAt: string;
}

export interface AlertEventsResponse {
  unreadCount: number;
  events: AlertEvent[];
}

export interface AlertRunSummary {
  sites: number;
  checked: number;
  failed: number;
  created: number;
}
