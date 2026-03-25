import { HttpRequest, HttpHandlerFn, HttpEvent, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject } from 'rxjs';
import { catchError, filter, take, switchMap } from 'rxjs/operators';
import { inject } from '@angular/core';
import { environment } from '@environments/environment';
import { AuthService } from './auth.service';

/**
 * JWT Interceptor — attaches Bearer token, handles 401 responses.
 *
 * Two distinct 401 cases:
 *   1. errorCode === "SESSION_REPLACED"  → another login took over this account.
 *      Force-logout immediately with a message; do NOT attempt refresh.
 *   2. Plain 401 (token expired)         → attempt refresh-token rotation.
 *      If successful, retry the original request transparently.
 *      If refresh fails → force-logout.
 *
 * Concurrent 401s are queued behind a single refresh call using BehaviorSubject.
 */

// Module-level state for the refresh queue (shared across all interceptor calls)
let isRefreshing = false;
const refreshTokenSubject = new BehaviorSubject<string | null>(null);

export function jwtInterceptor(req: HttpRequest<unknown>, next: HttpHandlerFn): Observable<HttpEvent<unknown>> {
  const authService = inject(AuthService);

  const isPublicEndpoint = req.url.includes('/api/Public/')
    || req.url.includes('/Workflow/invite-info/')
    || req.url.includes('/Workflow/register-vendor');
  const isAuthEndpoint   = req.url.includes('/api/Auth/');

  const token = localStorage.getItem(environment.jwtTokenName);
  if (token && !isPublicEndpoint) {
    req = attachToken(req, token);
  }

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && !isPublicEndpoint && !isAuthEndpoint) {
        const errorCode: string = error.error?.errorCode ?? '';

        if (errorCode === 'SESSION_REPLACED') {
          // Another device logged in — do not refresh, kick the user out immediately
          authService.forceLogout('SESSION_REPLACED');
          return throwError(() => error);
        }

        // Access token expired — try to rotate via refresh token
        return handleRefresh(req, next, authService, error);
      }
      return throwError(() => error);
    })
  );
}

function attachToken(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

function handleRefresh(
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
  authService: AuthService,
  originalError: HttpErrorResponse
): Observable<HttpEvent<unknown>> {

  if (!isRefreshing) {
    isRefreshing = true;
    refreshTokenSubject.next(null); // block queued requests

    return authService.refreshToken().pipe(
      switchMap((response) => {
        isRefreshing = false;
        const newToken: string = response.token;
        refreshTokenSubject.next(newToken); // unblock queued requests
        return next(attachToken(req, newToken));
      }),
      catchError((err) => {
        isRefreshing = false;
        refreshTokenSubject.next(null);
        authService.forceLogout('REFRESH_EXPIRED');
        return throwError(() => err);
      })
    );
  }

  // Another request is already refreshing — wait for the new token then retry
  return refreshTokenSubject.pipe(
    filter(token => token !== null),
    take(1),
    switchMap(token => next(attachToken(req, token!)))
  );
}

