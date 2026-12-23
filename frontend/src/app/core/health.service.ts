import { Injectable, inject, signal } from '@angular/core';
import { catchError, of, switchMap, timer } from 'rxjs';
import { ApiService } from './api.service';
import { HealthResponse, HealthState } from './models';

const POLL_MS = 30_000;

/** Polls /api/health. A failed request means the API itself is unreachable, which is its own state. */
@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly api = inject(ApiService);
  private started = false;

  readonly state = signal<HealthState>({ status: 'checking' });

  /** Begins polling /api/health every 30 s. Safe to call more than once; only the first call starts the timer. */
  start(): void {
    if (this.started) return;
    this.started = true;
    timer(0, POLL_MS)
      .pipe(
        switchMap(() =>
          this.api.getHealth().pipe(
            catchError((err) => of(this.fromError(err))),
          ),
        ),
      )
      .subscribe((result) => {
        const checkedAt = new Date();
        this.state.set(
          result === 'unreachable'
            ? { status: 'unreachable', checkedAt }
            : { status: result.status, checkedAt, detail: result },
        );
      });
  }

  /**
   * Converts a failed health request into a result. A 503 still carries a health body ("down");
   * anything else (network error, proxy error) means the API gave no usable answer.
   */
  private fromError(err: { status?: number; error?: HealthResponse }): HealthResponse | 'unreachable' {
    return err.status === 503 && err.error?.status ? err.error : 'unreachable';
  }
}
