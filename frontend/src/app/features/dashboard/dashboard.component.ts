import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AlertsResponse, DataSource, EnergyResponse, Period, PeriodQuery, Site } from '../../core/models';
import { EnergyChartComponent } from '../../shared/energy-chart.component';

const SOURCE_LABEL: Record<DataSource, string> = {
  live: 'Live weather data',
  cache: 'Recently fetched (cached)',
  snapshot: 'Offline snapshot',
};

@Component({
  selector: 'app-dashboard',
  imports: [FormsModule, DatePipe, DecimalPipe, EnergyChartComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(ApiService);

  protected readonly currentMonth = new Date().toISOString().slice(0, 7);
  protected readonly years = [0, 1, 2].map((n) => String(new Date().getFullYear() - n));

  protected readonly sites = signal<Site[]>([]);
  protected siteId = '';
  protected period: Period = 'month';
  protected month = this.currentMonth;
  protected year = this.years[0];
  protected threshold: number | null = null;

  protected readonly energy = signal<EnergyResponse | null>(null);
  protected readonly alerts = signal<AlertsResponse | null>(null);
  protected readonly loading = signal(false);
  protected readonly alertsLoading = signal(false);
  protected readonly error = signal('');
  protected readonly alertsError = signal('');

  protected readonly sourceLabel = computed(() => {
    const e = this.energy();
    return e ? SOURCE_LABEL[e.meta.source] : '';
  });

  /** True when the chosen period is not finished, e.g. the current month. */
  protected readonly partialRange = computed(() => {
    const r = this.energy()?.range;
    return !!r?.available && r.available.end < r.requested.end;
  });

  private energySub?: Subscription;
  private alertsSub?: Subscription;

  ngOnInit(): void {
    this.api.getSites().subscribe({
      next: (sites) => {
        this.sites.set(sites);
        if (sites.length) {
          this.siteId = sites[0].id;
          this.threshold = sites[0].defaultThresholdKwh;
          this.load();
        }
      },
      error: (err) => this.error.set(this.describe(err)),
    });
  }

  protected onSiteChange(): void {
    this.threshold = this.sites().find((s) => s.id === this.siteId)?.defaultThresholdKwh ?? null;
    this.load();
  }

  protected load(): void {
    if (!this.siteId) return;
    this.loading.set(true);
    this.error.set('');
    this.energySub?.unsubscribe(); // a newer choice replaces a request still in flight
    this.energySub = this.api.getEnergy(this.siteId, this.query()).subscribe({
      next: (res) => {
        this.energy.set(res);
        this.loading.set(false);
      },
      error: (err) => {
        this.energy.set(null);
        this.error.set(this.describe(err));
        this.loading.set(false);
      },
    });
    this.refreshAlerts();
  }

  protected refreshAlerts(): void {
    if (!this.siteId || !this.threshold || this.threshold <= 0) {
      this.alertsError.set('Enter a threshold above 0 kWh per day.');
      return;
    }
    this.alertsLoading.set(true);
    this.alertsError.set('');
    this.alertsSub?.unsubscribe();
    this.alertsSub = this.api.getAlerts(this.siteId, this.threshold, this.query()).subscribe({
      next: (res) => {
        this.alerts.set(res);
        this.alertsLoading.set(false);
      },
      error: (err) => {
        this.alerts.set(null);
        this.alertsError.set(this.describe(err));
        this.alertsLoading.set(false);
      },
    });
  }

  private query(): PeriodQuery {
    return { period: this.period, month: this.month, year: this.year };
  }

  private describe(err: HttpErrorResponse): string {
    if (err.status === 0) return 'Cannot reach the API. Check that the backend is running.';
    return err.error?.error ?? 'Something went wrong. Please try again.';
  }
}
