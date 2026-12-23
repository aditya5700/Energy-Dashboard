import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, HostListener, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { AlertEventsService } from '../core/alert-events.service';
import { AuthService } from '../core/auth.service';

const POLL_MS = 60_000;

/**
 * Bell icon with an unread badge, and a modal listing the stored alerts (site, day, consumption against the threshold,
 * severity). Admins also get "Run check now", which does what the background worker does on a timer.
 */
@Component({
  selector: 'app-alert-bell',
  imports: [DatePipe, DecimalPipe],
  template: `
    <button type="button" class="bell" (click)="toggle()" [attr.aria-label]="'Alerts, ' + alerts.events().length + ' total, ' + alerts.unread() + ' unread'"
            aria-haspopup="dialog" [attr.aria-expanded]="open()">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" />
      </svg>
      <!-- Red: alerts you have not seen yet. Grey: all alerts are seen, the number is how many exist (the list holds the latest 50). -->
      @if (alerts.unread() > 0) {
        <span class="badge">{{ alerts.unread() > 99 ? '99+' : alerts.unread() }}</span>
      } @else if (alerts.events().length > 0) {
        <span class="badge seen">{{ alerts.events().length >= 50 ? '50+' : alerts.events().length }}</span>
      }
    </button>

    @if (open()) {
      <div class="backdrop" (click)="close()"></div>
      <div class="modal card" role="dialog" aria-modal="true" aria-labelledby="alerts-title">
        <header>
          <h2 id="alerts-title">Alerts</h2>
          <button type="button" class="close" (click)="close()" aria-label="Close alerts">×</button>
        </header>

        @if (auth.isAdmin()) {
          <div class="run">
            <button type="button" class="btn secondary" (click)="run()" [disabled]="running()">
              {{ running() ? 'Checking…' : 'Run check now' }}
            </button>
            <span class="muted" aria-live="polite">{{ runMessage() || 'Also runs automatically in the background.' }}</span>
          </div>
        }

        @if (alerts.events().length === 0) {
          <p class="empty">No alerts. A site raises one when a day's consumption goes above its threshold.</p>
        } @else {
          <ul>
            @for (e of alerts.events(); track e.id) {
              <li [class]="e.severity">
                <div>
                  <strong>{{ e.siteName }}</strong>
                  <span class="muted">{{ e.date | date: 'EEE d MMM' }}</span>
                </div>
                <div class="detail">
                  {{ e.consumptionKwh | number: '1.1-1' }} kWh against a {{ e.thresholdKwh | number: '1.0-1' }} kWh threshold
                  (+{{ e.excessKwh | number: '1.1-1' }})
                </div>
                <span class="tag">{{ e.severity }}</span>
              </li>
            }
          </ul>
        }
      </div>
    }
  `,
  styles: `
    :host { position: relative; }
    .bell { position: relative; width: 38px; height: 38px; display: grid; place-items: center; border: 1px solid var(--border); background: var(--surface); border-radius: 999px; color: var(--text); }
    .bell:hover { background: #eef2f7; }
    .badge { position: absolute; top: -4px; right: -4px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: var(--crit); color: #fff; font-size: 11px; font-weight: 700; display: grid; place-items: center; }
    .badge.seen { background: #667085; }
    .backdrop { position: fixed; inset: 0; background: rgba(16, 24, 40, 0.35); z-index: 20; }
    .modal { position: fixed; z-index: 21; top: 8vh; left: 50%; transform: translateX(-50%); width: min(560px, 92vw); max-height: 80vh; overflow: auto; }
    header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    h2 { font-size: 18px; }
    .close { border: 0; background: none; font-size: 26px; line-height: 1; color: var(--muted); }
    .run { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; }
    .muted { color: var(--muted); font-size: 13px; }
    .empty { color: var(--muted); padding: 12px 0; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    li { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; padding: 10px 12px; border-radius: 8px; }
    li.warning { background: var(--warn-bg); }
    li.critical { background: var(--crit-bg); }
    li > div:first-child { display: flex; gap: 10px; align-items: baseline; }
    .detail { grid-column: 1; font-size: 13px; }
    .tag { grid-row: 1 / span 2; grid-column: 2; align-self: center; font-size: 12px; font-weight: 700; text-transform: capitalize; }
    .warning .tag { color: var(--warn); }
    .critical .tag { color: var(--crit); }
  `,
})
export class AlertBellComponent implements OnInit, OnDestroy {
  protected readonly alerts = inject(AlertEventsService);
  protected readonly auth = inject(AuthService);

  protected readonly open = signal(false);
  protected readonly running = signal(false);
  protected readonly runMessage = signal('');
  private timer?: ReturnType<typeof setInterval>;

  /** Loads the alerts now and then once a minute, so the badge stays current without a page reload. */
  ngOnInit(): void {
    this.alerts.refresh();
    this.timer = setInterval(() => this.alerts.refresh(), POLL_MS);
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }

  /** Opens or closes the panel. Opening marks everything as read for this user. */
  protected toggle(): void {
    if (this.open()) return this.close();
    this.open.set(true);
    this.runMessage.set('');
    this.alerts.markSeen();
  }

  protected close(): void {
    this.open.set(false);
  }

  /** Escape closes the modal. */
  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.close();
  }

  /** Admin: run the check now and say what happened. */
  protected run(): void {
    this.running.set(true);
    this.alerts.runCheck((summary) => {
      this.running.set(false);
      this.runMessage.set(
        !summary ? 'The check could not run. Try again.'
        : summary.failed > 0 ? `Checked ${summary.checked} of ${summary.sites} sites; ${summary.failed} failed.`
        : summary.created > 0 ? `Checked ${summary.checked} sites: ${summary.created} new alert${summary.created === 1 ? '' : 's'}.`
        : `Checked ${summary.checked} sites: nothing new.`,
      );
      this.alerts.markSeen(); // the admin is looking at the panel, so what the check just found counts as seen
    });
  }
}
