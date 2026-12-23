import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(private http: HttpClient) {}
  getMonthData(userId: number) {
    return this.http.get(`/api/energy/${userId}/month`);
  }
  getWeekData(userId: number) {
    return this.http.get(`/api/energy/${userId}/week`);
  }
  getYearData(userId: number) {
    return this.http.get(`/api/energy/${userId}/year`);
  }
}
