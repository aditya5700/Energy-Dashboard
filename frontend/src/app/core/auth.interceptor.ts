import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Adds the access token to a request. */
const withToken = (req: HttpRequest<unknown>, token: string) => req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });

/**
 * Adds the bearer token to API calls. When the server answers 401 (usually: the 15-minute access token expired),
 * it quietly refreshes the session once and retries the same request, so the user never notices.
 * If the refresh also fails, the session is over and the user goes back to the login page.
 * Login, refresh and logout calls are left alone (they do not use the bearer token, and a 401 there is an answer, not an expiry).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  if (req.url.includes('/api/auth/')) return next(req);

  const token = auth.token;
  return next(token ? withToken(req, token) : req).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse) || err.status !== 401) return throwError(() => err);
      return auth.refresh().pipe(
        switchMap((fresh) => next(withToken(req, fresh))), // retried once; a second 401 is returned to the caller as is
        catchError((refreshErr: unknown) => {
          if (refreshErr instanceof HttpErrorResponse && refreshErr.status === 401) auth.endSession(); // the session really is over
          return throwError(() => refreshErr);
        }),
      );
    }),
  );
};
