export type Period = 'week' | 'month' | 'year';
export type DataSource = 'live' | 'cache' | 'snapshot';

export interface Site {
  id: string;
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
  siteId: string;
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

export interface LoginResponse {
  token: string;
  user: { username: string; role: Role };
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
