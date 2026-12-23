import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { authInterceptor } from './auth.interceptor';
import { SessionResponse } from './models';

const session = (token: string): SessionResponse => ({
  accessToken: token,
  expiresIn: 900,
  user: { username: 'someone', role: 'admin', tenant: { id: 1, name: 'Demo' } },
});
const unauthorized = { status: 401, statusText: 'Unauthorized' };

/** Real AuthService and interceptor, fake network. Starts signed in with the access token `first`. */
function setup(first = 'first') {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'login', children: [] }]), // ending a session navigates here
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  const backend = TestBed.inject(HttpTestingController);
  const auth = TestBed.inject(AuthService);
  auth.login('someone', 'pw').subscribe();
  backend.expectOne('/api/auth/login').flush(session(first));
  return { http: TestBed.inject(HttpClient), backend, auth, router: TestBed.inject(Router) };
}

describe('authInterceptor', () => {
  it('adds the bearer token to API requests', () => {
    const { http, backend } = setup('abc123');
    http.get('/api/sites').subscribe();
    const req = backend.expectOne('/api/sites');
    expect(req.request.headers.get('Authorization')).toBe('Bearer abc123');
    req.flush([]);
  });

  it('does not attach the bearer token to auth endpoints', () => {
    const { http, backend } = setup();
    http.post('/api/auth/login', {}).subscribe();
    const req = backend.expectOne('/api/auth/login');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush(session('x'));
  });

  it('on 401 refreshes the session once and retries the request with the new token', () => {
    const { http, backend, auth } = setup('old');
    let result: unknown;
    http.get('/api/sites').subscribe((r) => (result = r));

    backend.expectOne('/api/sites').flush({}, unauthorized);
    const refresh = backend.expectOne('/api/auth/refresh');
    expect(refresh.request.headers.get('X-Requested-With')).toBe('energy-dashboard'); // CSRF header
    refresh.flush(session('new'));

    const retry = backend.expectOne('/api/sites');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new');
    retry.flush(['site']);

    expect(result).toEqual(['site']);
    expect(auth.token).toBe('new');
  });

  it('shares ONE refresh between requests that expire together (refresh tokens are single-use)', () => {
    const { http, backend } = setup('old');
    http.get('/api/sites').subscribe();
    http.get('/api/users').subscribe();

    backend.expectOne('/api/sites').flush({}, unauthorized);
    backend.expectOne('/api/users').flush({}, unauthorized);
    backend.expectOne('/api/auth/refresh').flush(session('new')); // expectOne fails if there were two

    backend.expectOne('/api/sites').flush([]);
    backend.expectOne('/api/users').flush([]);
  });

  it('ends the session and goes to /login when the refresh is rejected', () => {
    const { http, backend, auth, router } = setup('old');
    const navigate = vi.spyOn(router, 'navigate');
    http.get('/api/sites').subscribe({ error: () => undefined });

    backend.expectOne('/api/sites').flush({}, unauthorized);
    backend.expectOne('/api/auth/refresh').flush({}, unauthorized);

    expect(auth.token).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('does not refresh for errors other than 401', () => {
    const { http, backend } = setup();
    let status = 0;
    http.get('/api/sites').subscribe({ error: (e) => (status = e.status) });
    backend.expectOne('/api/sites').flush({}, { status: 500, statusText: 'Server Error' });
    backend.expectNone('/api/auth/refresh');
    expect(status).toBe(500);
  });
});
