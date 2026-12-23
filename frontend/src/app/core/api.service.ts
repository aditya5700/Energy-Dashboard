import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AlertsResponse, AppUser, EnergyResponse, HealthResponse, LoginResponse, NewUser, PeriodQuery, Site } from './models';

/** The only place that knows API URLs. Components call these methods and never build URLs themselves. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  /** POST /api/auth/login: exchange credentials for a token and the user's role. */
  login(username: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>('/api/auth/login', { username, password });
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
  getEnergy(siteId: string, query: PeriodQuery): Observable<EnergyResponse> {
    return this.http.get<EnergyResponse>(`/api/sites/${siteId}/energy`, { params: this.periodParams(query) });
  }

  /** GET /api/alerts: days above `thresholdKwh` in the period. */
  getAlerts(siteId: string, thresholdKwh: number, query: PeriodQuery): Observable<AlertsResponse> {
    const params = this.periodParams(query).set('siteId', siteId).set('threshold', thresholdKwh);
    return this.http.get<AlertsResponse>('/api/alerts', { params });
  }

  /** Builds the query string. Only sends `month` for the month view and `year` for the year view. */
  private periodParams(query: PeriodQuery): HttpParams {
    let params = new HttpParams().set('period', query.period);
    if (query.period === 'month' && query.month) params = params.set('month', query.month);
    if (query.period === 'year' && query.year) params = params.set('year', query.year);
    return params;
  }
}
