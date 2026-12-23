import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { HealthIndicatorComponent } from '../../shared/health-indicator.component';
import { HealthService } from '../../core/health.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule, HealthIndicatorComponent],
  template: `
    <div class="health"><app-health-indicator /></div>
    <form class="card" (ngSubmit)="submit()" #f="ngForm" novalidate>
      <h1>Admin sign in</h1>
      <p class="hint">Demo credentials: <code>admin</code> / <code>admin123</code></p>

      <label for="user">Username</label>
      <input id="user" class="field" name="username" [(ngModel)]="username" required autocomplete="username" />

      <label for="pass">Password</label>
      <input id="pass" class="field" name="password" type="password" [(ngModel)]="password" required
             autocomplete="current-password" />

      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

      <button class="btn" type="submit" [disabled]="busy() || !username || !password">
        {{ busy() ? 'Signing in…' : 'Sign in' }}
      </button>
    </form>
  `,
  styles: `
    :host { min-height: 100vh; display: grid; place-items: center; padding: 24px; position: relative; }
    .health { position: absolute; top: 20px; right: 24px; }
    form { width: 100%; max-width: 380px; display: flex; flex-direction: column; gap: 6px; padding: 28px; }
    h1 { font-size: 22px; }
    .hint { color: var(--muted); margin-bottom: 10px; font-size: 13px; }
    code { background: #eef1f6; padding: 1px 5px; border-radius: 4px; }
    label { font-weight: 600; font-size: 13px; margin-top: 8px; }
    .btn { margin-top: 16px; }
    .error { color: var(--crit); background: var(--crit-bg); padding: 8px 10px; border-radius: 8px; margin-top: 8px; font-size: 14px; }
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  constructor() {
    inject(HealthService).start();
  }

  protected username = '';
  protected password = '';
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected submit(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.auth.login(this.username, this.password).subscribe({
      next: () => this.router.navigate(['/dashboard']),
      error: (err: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(
          err.status === 401 ? 'Invalid username or password.'
          : err.status === 0 ? 'Cannot reach the API. Is the backend running?'
          : 'Sign in failed. Please try again.',
        );
      },
    });
  }
}
