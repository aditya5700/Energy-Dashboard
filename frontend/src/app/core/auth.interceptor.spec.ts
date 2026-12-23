import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { authInterceptor } from './auth.interceptor';

/** Sets up HttpClient with the real interceptor and a fake backend. A signed-in session is optional. */
function setup(token: string | null) {
  sessionStorage.clear();
  if (token) {
    sessionStorage.setItem('energy.token', token);
    sessionStorage.setItem('energy.user', 'someone');
    sessionStorage.setItem('energy.role', 'admin');
  }
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'login', children: [] }]), // logout() navigates here
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  return { http: TestBed.inject(HttpClient), backend: TestBed.inject(HttpTestingController) };
}

describe('authInterceptor', () => {
  afterEach(() => sessionStorage.clear());

  it('adds the bearer token to API requests', () => {
    const { http, backend } = setup('abc123');
    http.get('/api/sites').subscribe();
    const req = backend.expectOne('/api/sites');
    expect(req.request.headers.get('Authorization')).toBe('Bearer abc123');
    req.flush([]);
  });

  it('does not attach a token to the login request', () => {
    const { http, backend } = setup('abc123');
    http.post('/api/auth/login', {}).subscribe();
    const req = backend.expectOne('/api/auth/login');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('clears the session when the server answers 401', () => {
    const { http, backend } = setup('expired');
    http.get('/api/sites').subscribe({ error: () => undefined });
    backend.expectOne('/api/sites').flush({ error: 'Session expired' }, { status: 401, statusText: 'Unauthorized' });
    expect(sessionStorage.getItem('energy.token')).toBeNull();
  });
});
