import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { CanActivateFn, UrlTree, provideRouter } from '@angular/router';
import { adminGuard, authGuard } from './auth.guard';

/** Runs a guard the way the router would, inside the injection context. */
function run(guard: CanActivateFn): boolean | UrlTree {
  return TestBed.runInInjectionContext(() => guard({} as never, {} as never)) as boolean | UrlTree;
}

/** The session is read from sessionStorage when AuthService is created, so set it up first. */
function signIn(role: 'admin' | 'viewer' | null): void {
  sessionStorage.clear();
  if (role) {
    sessionStorage.setItem('energy.token', 'a-token');
    sessionStorage.setItem('energy.user', 'someone');
    sessionStorage.setItem('energy.role', role);
  }
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
}

describe('route guards', () => {
  afterEach(() => sessionStorage.clear());

  it('authGuard sends signed-out users to /login', () => {
    signIn(null);
    expect(String(run(authGuard))).toBe('/login');
  });

  it('authGuard lets signed-in users through', () => {
    signIn('viewer');
    expect(run(authGuard)).toBe(true);
  });

  it('adminGuard redirects viewers to the dashboard', () => {
    signIn('viewer');
    expect(String(run(adminGuard))).toBe('/dashboard');
  });

  it('adminGuard lets admins through', () => {
    signIn('admin');
    expect(run(adminGuard)).toBe(true);
  });
});
