import { Injectable, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import { AlertEvent, AlertRunSummary } from './models';

/** The stored alerts behind the bell: the list, the unread count for this user, and the actions on them. */
@Injectable({ providedIn: 'root' })
export class AlertEventsService {
  private readonly api = inject(ApiService);

  readonly events = signal<AlertEvent[]>([]);
  readonly unread = signal(0);

  /** Fetches the latest alerts and unread count. A failure is ignored: the bell just keeps its last state. */
  refresh(): void {
    this.api.getAlertEvents().subscribe({
      next: (res) => {
        this.events.set(res.events);
        this.unread.set(res.unreadCount);
      },
      error: () => undefined,
    });
  }

  /** Called when the panel opens: everything shown now counts as read for this user. */
  markSeen(): void {
    this.unread.set(0);
    this.api.markAlertsSeen().subscribe({ error: () => undefined });
  }

  /** Admin action: run the check now, then reload the list. The callback receives the result (or null if it failed). */
  runCheck(done: (summary: AlertRunSummary | null) => void): void {
    this.api.runAlertCheck().subscribe({
      next: (summary) => {
        this.refresh();
        done(summary);
      },
      error: () => done(null),
    });
  }
}
