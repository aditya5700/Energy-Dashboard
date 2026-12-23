import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { AppUser, Role } from '../../core/models';

/** Admin-only: list the people who can sign in and add new ones. Users are stored in PostgreSQL. */
@Component({
  selector: 'app-users',
  imports: [FormsModule, DatePipe],
  template: `
    <div class="grid">
      <section class="card">
        <h2>Add a user</h2>
        <form (ngSubmit)="add()" #f="ngForm" novalidate>
          <label for="username">Username</label>
          <input id="username" name="username" class="field" [(ngModel)]="username" autocomplete="off"
                 placeholder="e.g. priya.sharma" />
          <small>3–32 characters: letters, numbers, dot, dash, underscore.</small>

          <label for="password">Password</label>
          <input id="password" name="password" type="password" class="field" [(ngModel)]="password"
                 autocomplete="new-password" />
          <small>At least 8 characters. It is stored as a salted hash.</small>

          <label for="role">Role</label>
          <select id="role" name="role" class="field" [(ngModel)]="role">
            <option value="viewer">Viewer (dashboard only)</option>
            <option value="admin">Admin (can manage users)</option>
          </select>

          @if (error()) { <p class="msg error" role="alert">{{ error() }}</p> }
          @if (success()) { <p class="msg ok" role="status">{{ success() }}</p> }

          <button class="btn" type="submit" [disabled]="busy() || !username || !password">
            {{ busy() ? 'Adding…' : 'Add user' }}
          </button>
        </form>
      </section>

      <section class="card">
        <h2>Users <small>{{ users().length }}</small></h2>
        @if (loadError()) {
          <p class="msg error" role="alert">{{ loadError() }}</p>
        } @else {
          <table>
            <thead><tr><th>Username</th><th>Role</th><th>Added</th></tr></thead>
            <tbody>
              @for (u of users(); track u.id) {
                <tr>
                  <td>{{ u.username }}</td>
                  <td><span class="role" [class.admin]="u.role === 'admin'">{{ u.role }}</span></td>
                  <td>{{ u.createdAt | date: 'd MMM y, HH:mm' }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      </section>
    </div>
  `,
  styles: `
    .grid { display: grid; grid-template-columns: minmax(280px, 380px) 1fr; gap: 14px; align-items: start; }
    @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } }
    h2 { font-size: 15px; margin-bottom: 10px; }
    h2 small { color: var(--muted); font-weight: 400; margin-left: 6px; }
    form { display: flex; flex-direction: column; gap: 4px; }
    label { font-size: 12px; font-weight: 600; color: var(--muted); margin-top: 8px; }
    small { color: var(--muted); font-size: 12px; }
    .btn { margin-top: 14px; align-self: flex-start; }
    .msg { padding: 8px 10px; border-radius: 8px; font-size: 14px; margin-top: 10px; }
    .msg.error { background: var(--crit-bg); color: var(--crit); }
    .msg.ok { background: #e6f6ec; color: #0b6b34; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid var(--border); }
    thead th { color: var(--muted); font-size: 12px; font-weight: 600; }
    .role { font-size: 12px; font-weight: 600; text-transform: capitalize; padding: 2px 9px; border-radius: 999px; background: #eef1f6; }
    .role.admin { background: #e8eefc; color: #1d4ed8; }
  `,
})
export class UsersComponent implements OnInit {
  private readonly api = inject(ApiService);

  protected readonly users = signal<AppUser[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly loadError = signal('');

  protected username = '';
  protected password = '';
  protected role: Role = 'viewer';

  /** Loads the current user list when the page opens. */
  ngOnInit(): void {
    this.refresh();
  }

  /** Submits the form. On success shows a confirmation, clears the form and reloads the list; on failure shows the server's message (e.g. 'already taken'). */
  protected add(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.success.set('');
    this.api.createUser({ username: this.username.trim(), password: this.password, role: this.role }).subscribe({
      next: (user) => {
        this.success.set(`Added ${user.username} as ${user.role}.`);
        this.username = '';
        this.password = '';
        this.busy.set(false);
        this.refresh();
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err.status === 0 ? 'Cannot reach the API.' : (err.error?.error ?? 'Could not add the user.'));
        this.busy.set(false);
      },
    });
  }

  /** Reloads the user list from the API. */
  private refresh(): void {
    this.api.getUsers().subscribe({
      next: (users) => {
        this.users.set(users);
        this.loadError.set('');
      },
      error: (err: HttpErrorResponse) => this.loadError.set(err.error?.error ?? 'Could not load users.'),
    });
  }
}
