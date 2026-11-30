import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token();
  const requestToken = token;

  // Backend ocekuje "Bearer <jwt>" (JWTValidator radi substring(7))
  const authReq =
    token && !req.url.startsWith('/auth')
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

  if (!token && !req.url.startsWith('/auth')) {
    return throwError(
      () =>
        new HttpErrorResponse({
          status: 401,
          statusText: 'Unauthorized',
          url: req.url,
          error: { message: 'Authentication is required for this request.' },
        }),
    );
  }

  return next(authReq).pipe(
    catchError((err) => {
      if (
        err.status === 401 &&
        !req.url.startsWith('/auth') &&
        auth.isLoggedIn() &&
        auth.token() === requestToken
      ) {
        auth.logout();
      }
      return throwError(() => err);
    }),
  );
};
