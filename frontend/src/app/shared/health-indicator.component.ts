import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { HealthService } from '../core/health.service';

type Tone = 'ok' | 'warn' | 'bad' | 'idle';

/** A status pill driven by /api/health. Click it for the details behind the colour. */
@Component({
  selector: 'app-health-indicator',
  imports: [DatePipe],
  template: `
    <div class="wrap">
      <button type="button" class="pill" [class]="tone()" (click)="open.set(!open())"
              [attr.aria-expanded]="open()" aria-controls="health-panel" aria-live="polite">
        <span class="dot"></span>{{ label() }}
      </button>

      @if (open()) {
        <div class="panel card" id="health-panel" role="dialog" aria-label="System health">
          <h3>System health</h3>
          @let s = health.state();
          @if (s.status === 'checking') {
            <p class="muted">Checking…</p>
          } @else if (s.status === 'unreachable') {
            <p>The API did not respond. Check that the backend is running on port 3000.</p>
            <p class="muted">Last checked {{ s.checkedAt | date: 'mediumTime' }}</p>
          } @else {
            <dl>
              <dt>API</dt><dd>{{ s.detail.status }} · v{{ s.detail.version }}</dd>
              <dt>Uptime</dt><dd>{{ uptime(s.detail.uptimeSeconds) }}</dd>
              <dt>Weather service</dt>
              <dd>{{ s.detail.checks.weatherApi.status }} · {{ s.detail.checks.weatherApi.latencyMs }} ms</dd>
              <dt>Database</dt>
              <dd>{{ s.detail.checks.database.status }} · {{ s.detail.checks.database.latencyMs }} ms</dd>
              <dt>Offline snapshot</dt>
              <dd>{{ s.detail.checks.snapshot.available ? 'available' : 'missing' }}</dd>
              <dt>Last data source</dt><dd>{{ s.detail.checks.lastDataSource ?? 'none yet' }}</dd>
            </dl>
            @if (s.status === 'degraded') {
              <p class="note">Part of the system is down. Weather data may come from the saved snapshot, and sign-in or user changes may fail.</p>
            }
            <p class="muted">Checked {{ s.checkedAt | date: 'mediumTime' }} · refreshes every 30 s</p>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .wrap { position: relative; }
    .pill {
      display: inline-flex; align-items: center; gap: 8px; border-radius: 999px;
      padding: 6px 12px; border: 1px solid var(--border); background: var(--surface);
      font-size: 13px; font-weight: 600;
    }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--muted); }
    .ok .dot { background: var(--ok); box-shadow: 0 0 0 3px rgba(18, 161, 80, 0.2); }
    .warn .dot { background: #f59e0b; box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.25); }
    .bad .dot { background: var(--crit); box-shadow: 0 0 0 3px rgba(198, 40, 40, 0.2); }
    .panel { position: absolute; right: 0; top: 40px; width: 300px; z-index: 10; font-size: 14px; }
    h3 { font-size: 15px; margin-bottom: 8px; }
    dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0 0 8px; }
    dt { color: var(--muted); }
    dd { margin: 0; text-align: right; }
    .muted { color: var(--muted); font-size: 12px; }
    .note { background: var(--warn-bg); color: var(--warn); padding: 6px 8px; border-radius: 6px; margin-bottom: 8px; }
  `,
})
export class HealthIndicatorComponent {
  protected readonly health = inject(HealthService);
  protected readonly open = signal(false);

  /** Colour of the pill, derived from the health status. */
  protected readonly tone = computed<Tone>(() => {
    switch (this.health.state().status) {
      case 'ok': return 'ok';
      case 'degraded': return 'warn';
      case 'down':
      case 'unreachable': return 'bad';
      default: return 'idle';
    }
  });

  /** Text of the pill. */
  protected readonly label = computed(() => {
    switch (this.health.state().status) {
      case 'ok': return 'All systems operational';
      case 'degraded': return 'Degraded';
      case 'down': return 'Data unavailable';
      case 'unreachable': return 'API unreachable';
      default: return 'Checking…';
    }
  });

  /** Seconds -> '45s', '12m' or '3h 5m'. */
  protected uptime(seconds: number): string {
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  }
}
