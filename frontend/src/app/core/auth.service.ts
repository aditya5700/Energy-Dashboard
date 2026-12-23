import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { ApiService } from './api.service';

const TOKEN_KEY = 'energy.token';
const USER_KEY = 'energy.user';

/** Holds the session. The token lives in sessionStorage, so it is gone when the tab closes. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  private readonly tokenSig = signal<string | null>(sessionStorage.getItem(TOKEN_KEY));
  readonly username = signal<string | null>(sessionStorage.getItem(USER_KEY));
  readonly isAuthenticated = computed(() => this.tokenSig() !== null);

  get token(): string | null {
    return this.tokenSig();
  }

  login(username: string, password: string) {
    return this.api.login(username, password).pipe(
      tap((res) => {
        sessionStorage.setItem(TOKEN_KEY, res.token);
        sessionStorage.setItem(USER_KEY, res.user.username);
        this.tokenSig.set(res.token);
        this.username.set(res.user.username);
      }),
    );
  }

  logout(): void {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    this.tokenSig.set(null);
    this.username.set(null);
    this.router.navigate(['/login']);
  }
}
