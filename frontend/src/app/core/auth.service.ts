import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { ApiService } from './api.service';
import { Role } from './models';

const TOKEN_KEY = 'energy.token';
const USER_KEY = 'energy.user';
const ROLE_KEY = 'energy.role';

/** Holds the session. It lives in sessionStorage, so it is gone when the tab closes. The server still checks every request. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  private readonly tokenSig = signal<string | null>(sessionStorage.getItem(TOKEN_KEY));
  readonly username = signal<string | null>(sessionStorage.getItem(USER_KEY));
  readonly role = signal<Role | null>(sessionStorage.getItem(ROLE_KEY) as Role | null);
  readonly isAuthenticated = computed(() => this.tokenSig() !== null);
  readonly isAdmin = computed(() => this.role() === 'admin');

  /** The current token, read by the HTTP interceptor to authorise requests. */
  get token(): string | null {
    return this.tokenSig();
  }

  /** Signs in via the API and, on success, stores the token, username and role (in memory and sessionStorage). */
  login(username: string, password: string) {
    return this.api.login(username, password).pipe(
      tap((res) => {
        sessionStorage.setItem(TOKEN_KEY, res.token);
        sessionStorage.setItem(USER_KEY, res.user.username);
        sessionStorage.setItem(ROLE_KEY, res.user.role);
        this.tokenSig.set(res.token);
        this.username.set(res.user.username);
        this.role.set(res.user.role);
      }),
    );
  }

  /** Clears the session everywhere and returns to the login page. */
  logout(): void {
    [TOKEN_KEY, USER_KEY, ROLE_KEY].forEach((key) => sessionStorage.removeItem(key));
    this.tokenSig.set(null);
    this.username.set(null);
    this.role.set(null);
    this.router.navigate(['/login']);
  }
}
