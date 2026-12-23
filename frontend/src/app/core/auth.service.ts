import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, firstValueFrom, map, of, shareReplay, tap } from 'rxjs';
import { ApiService } from './api.service';
import { SessionResponse, SessionUser } from './models';

/**
 * Holds the session.
 *  - The access token (15 min) lives only in memory: nothing in localStorage or sessionStorage, so a script
 *    injected into the page has nothing durable to steal.
 *  - The long-lived refresh token is an httpOnly cookie that this code can never read. After a page reload the
 *    memory is empty, so `restoreSession()` asks the server for a fresh access token using that cookie.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  private readonly tokenSig = signal<string | null>(null);
  readonly user = signal<SessionUser | null>(null);
  readonly username = computed(() => this.user()?.username ?? null);
  readonly role = computed(() => this.user()?.role ?? null);
  readonly tenantName = computed(() => this.user()?.tenant.name ?? null);
  readonly isAuthenticated = computed(() => this.tokenSig() !== null);
  readonly isAdmin = computed(() => this.role() === 'admin');

  /** The refresh request currently in flight, shared by every caller (see refresh()). */
  private inflight: Observable<string> | null = null;

  /** The current access token, read by the HTTP interceptor to authorise requests. */
  get token(): string | null {
    return this.tokenSig();
  }

  /** Signs in via the API and keeps the access token and user in memory. */
  login(username: string, password: string): Observable<SessionResponse> {
    return this.api.login(username, password).pipe(tap((res) => this.setSession(res)));
  }

  /**
   * Runs once at app start (see app.config.ts). If the refresh cookie is still valid the user is signed in again
   * without typing a password; if not, they simply stay signed out. Never throws, so the app always starts.
   */
  restoreSession(): Promise<void> {
    return firstValueFrom(this.refresh().pipe(map(() => undefined), catchError(() => of(undefined))));
  }

  /**
   * Gets a new access token using the refresh cookie. Several requests can fail with 401 at the same moment
   * (the token just expired), but refresh tokens are single-use, so they must share ONE refresh call.
   * Emits the new access token, or errors if the session is over.
   */
  refresh(): Observable<string> {
    if (!this.inflight) {
      this.inflight = this.api.refresh().pipe(
        tap((res) => this.setSession(res)),
        map((res) => res.accessToken),
        finalize(() => (this.inflight = null)),
        shareReplay(1),
      );
    }
    return this.inflight;
  }

  /** Ends the session on the server (revokes the refresh token family), then clears it here and shows the login page. */
  logout(): void {
    this.api.logout().pipe(catchError(() => of(undefined))).subscribe(() => this.endSession());
  }

  /** Clears the session locally and goes to the login page. Used when the server has already refused the session. */
  endSession(): void {
    this.tokenSig.set(null);
    this.user.set(null);
    this.router.navigate(['/login']);
  }

  /** Stores a login or refresh result in memory. */
  private setSession(res: SessionResponse): void {
    this.tokenSig.set(res.accessToken);
    this.user.set(res.user);
  }
}
