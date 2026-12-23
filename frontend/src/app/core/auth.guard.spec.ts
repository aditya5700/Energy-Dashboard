import { TestBed } from '@angular/core/testing';
import { CanActivateFn, UrlTree, provideRouter } from '@angular/router';
import { adminGuard, authGuard } from './auth.guard';
import { AuthService } from './auth.service';

/** Runs a guard the way the router would, inside the injection context. */
function run(guard: CanActivateFn): boolean | UrlTree {
  return TestBed.runInInjectionContext(() => guard({} as never, {} as never)) as boolean | UrlTree;
}

/** Sets up the guards with a stand-in session, so the test states exactly who is signed in. */
function signIn(role: 'admin' | 'viewer' | null): void {
  const fake = { isAuthenticated: () => role !== null, isAdmin: () => role === 'admin' };
  TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: fake }] });
}

describe('route guards', () => {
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
