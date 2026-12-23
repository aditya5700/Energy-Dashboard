import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AlertsResponse, AppUser, EnergyResponse, HealthResponse, LoginResponse, NewUser, PeriodQuery, Site } from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  login(username: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>('/api/auth/login', { username, password });
  }

  getHealth(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>('/api/health');
  }

  getUsers(): Observable<AppUser[]> {
    return this.http.get<AppUser[]>('/api/users');
  }

  createUser(user: NewUser): Observable<AppUser> {
    return this.http.post<AppUser>('/api/users', user);
  }

  getSites(): Observable<Site[]> {
    return this.http.get<Site[]>('/api/sites');
  }

  getEnergy(siteId: string, query: PeriodQuery): Observable<EnergyResponse> {
    return this.http.get<EnergyResponse>(`/api/sites/${siteId}/energy`, { params: this.periodParams(query) });
  }

  getAlerts(siteId: string, thresholdKwh: number, query: PeriodQuery): Observable<AlertsResponse> {
    const params = this.periodParams(query).set('siteId', siteId).set('threshold', thresholdKwh);
    return this.http.get<AlertsResponse>('/api/alerts', { params });
  }

  private periodParams(query: PeriodQuery): HttpParams {
    let params = new HttpParams().set('period', query.period);
    if (query.period === 'month' && query.month) params = params.set('month', query.month);
    if (query.period === 'year' && query.year) params = params.set('year', query.year);
    return params;
  }
}
