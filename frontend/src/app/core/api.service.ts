import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AlertEventsResponse, AlertRunSummary, AlertsResponse, AppUser, EnergyResponse, HealthResponse, NewUser, PeriodQuery, SessionResponse, Site } from './models';

const CSRF_HEADER = { 'X-Requested-With': 'energy-dashboard' };

/** The only place that knows API URLs. Components call these methods and never build URLs themselves. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  /** POST /api/auth/login: exchange credentials for an access token. The server also sets the refresh cookie. */
  login(username: string, password: string): Observable<SessionResponse> {
    return this.http.post<SessionResponse>('/api/auth/login', { username, password });
  }

  /**
   * POST /api/auth/refresh: trade the refresh cookie (sent automatically by the browser) for a new access token.
   * The custom header is the CSRF defence: a cross-site form cannot set it, and the server rejects the call without it.
   */
  refresh(): Observable<SessionResponse> {
    return this.http.post<SessionResponse>('/api/auth/refresh', null, { headers: CSRF_HEADER });
  }

  /** POST /api/auth/logout: revokes the session on the server and clears the cookie. */
  logout(): Observable<void> {
    return this.http.post<void>('/api/auth/logout', null, { headers: CSRF_HEADER });
  }

  /** GET /api/health: public status of the API, the weather service and the database. */
  getHealth(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>('/api/health');
  }

  /** GET /api/users (admin only): everyone who can sign in. */
  getUsers(): Observable<AppUser[]> {
    return this.http.get<AppUser[]>('/api/users');
  }

  /** POST /api/users (admin only): add a user. */
  createUser(user: NewUser): Observable<AppUser> {
    return this.http.post<AppUser>('/api/users', user);
  }

  /** GET /api/sites: the sites for the dropdown. */
  getSites(): Observable<Site[]> {
    return this.http.get<Site[]>('/api/sites');
  }

  /** GET /api/sites/:id/energy: chart series and summary for a site and period. */
  getEnergy(siteId: number, query: PeriodQuery): Observable<EnergyResponse> {
    return this.http.get<EnergyResponse>(`/api/sites/${siteId}/energy`, { params: this.periodParams(query) });
  }

  /** GET /api/alerts: days above `thresholdKwh` in the period. */
  getAlerts(siteId: number, thresholdKwh: number, query: PeriodQuery): Observable<AlertsResponse> {
    const params = this.periodParams(query).set('siteId', String(siteId)).set('threshold', thresholdKwh);
    return this.http.get<AlertsResponse>('/api/alerts', { params });
  }

  /** PATCH /api/sites/:id (admin): save the site's alert threshold. */
  updateThreshold(siteId: number, alertThresholdKwh: number): Observable<Site> {
    return this.http.patch<Site>(`/api/sites/${siteId}`, { alertThresholdKwh });
  }

  /** GET /api/alerts/events: stored alerts for the tenant, plus how many this user has not seen. */
  getAlertEvents(): Observable<AlertEventsResponse> {
    return this.http.get<AlertEventsResponse>('/api/alerts/events');
  }

  /** POST /api/alerts/events/seen: the user opened the alert panel. */
  markAlertsSeen(): Observable<void> {
    return this.http.post<void>('/api/alerts/events/seen', null);
  }

  /** POST /api/alerts/run (admin): run the alert check now for this tenant's sites. */
  runAlertCheck(): Observable<AlertRunSummary> {
    return this.http.post<AlertRunSummary>('/api/alerts/run', null);
  }

  /** Builds the query string. Only sends `month` for the month view and `year` for the year view. */
  private periodParams(query: PeriodQuery): HttpParams {
    let params = new HttpParams().set('period', query.period);
    if (query.period === 'month' && query.month) params = params.set('month', query.month);
    if (query.period === 'year' && query.year) params = params.set('year', query.year);
    return params;
  }
}
