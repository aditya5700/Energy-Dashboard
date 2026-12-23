import { Component, inject, OnInit } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { HealthService } from '../core/health.service';
import { AlertBellComponent } from '../shared/alert-bell.component';
import { HealthIndicatorComponent } from '../shared/health-indicator.component';

/** The signed-in layout: sidebar, header with the health pill, and the page outlet. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, HealthIndicatorComponent, AlertBellComponent],
  template: `
    <aside class="sidebar">
      <div class="brand">
        <span class="logo" aria-hidden="true">⚡</span>
        <div>
          <strong>Energy Dashboard</strong>
          <small>{{ auth.tenantName() }}</small>
        </div>
      </div>
      <nav aria-label="Main">
        <a routerLink="/dashboard" routerLinkActive="active">Dashboard</a>
        @if (auth.isAdmin()) {
          <a routerLink="/users" routerLinkActive="active">Users</a>
        }
        <button type="button" class="logout" (click)="auth.logout()">Log out</button>
      </nav>
    </aside>

    <div class="main">
      <header class="topbar">
        <div>
          <h1>Welcome, {{ auth.username() }} <span class="role">{{ auth.role() }}</span></h1>
          <p>Monitor generation, consumption and grid export per site.</p>
        </div>
        <div class="actions">
          <app-alert-bell />
          <app-health-indicator />
        </div>
      </header>
      <main><router-outlet /></main>
    </div>
  `,
  styles: `
    :host { display: grid; grid-template-columns: 230px 1fr; min-height: 100vh; }
    .sidebar { background: #101828; color: #fff; padding: 22px 16px; display: flex; flex-direction: column; gap: 28px; }
    .brand { display: flex; align-items: center; gap: 10px; }
    .brand small { display: block; color: #98a2b3; font-size: 12px; }
    .logo { background: #f5b301; width: 36px; height: 36px; display: grid; place-items: center; border-radius: 10px; }
    nav { display: flex; flex-direction: column; gap: 4px; }
    nav a, .logout {
      color: #d0d5dd; text-decoration: none; padding: 9px 12px; border-radius: 8px;
      background: none; border: 0; text-align: left; font-size: 15px;
    }
    nav a:hover, .logout:hover { background: #1d2939; color: #fff; }
    nav a.active { background: #1d2939; color: #fff; font-weight: 600; }
    .main { min-width: 0; }
    .topbar {
      display: flex; justify-content: space-between; align-items: flex-start; gap: 16px;
      padding: 22px 28px 6px;
    }
    h1 { font-size: 22px; }
    .role { font-size: 12px; font-weight: 600; text-transform: capitalize; background: #e8eefc; color: #1d4ed8; padding: 2px 9px; border-radius: 999px; vertical-align: middle; margin-left: 6px; }
    .actions { display: flex; align-items: center; gap: 10px; }
    .topbar p { color: var(--muted); margin-top: 2px; }
    main { padding: 14px 28px 40px; }
    @media (max-width: 800px) {
      :host { grid-template-columns: 1fr; }
      .sidebar { flex-direction: row; align-items: center; padding: 12px 16px; gap: 16px; }
      nav { flex-direction: row; }
      .topbar, main { padding-left: 16px; padding-right: 16px; }
    }
  `,
})
export class ShellComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly health = inject(HealthService);

  /** Starts health polling once the signed-in layout appears, so the header pill stays current. */
  ngOnInit(): void {
    this.health.start();
  }
}
