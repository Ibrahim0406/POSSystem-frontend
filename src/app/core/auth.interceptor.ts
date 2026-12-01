import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token();
  const requestToken = token;
  const isAuthRequest = req.url.startsWith('/auth/');

  const authReq =
    token && !isAuthRequest
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

  if (!token && !isAuthRequest) {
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
      if (err.status !== 401 || isAuthRequest || !auth.isLoggedIn()) {
        return throwError(() => err);
      }

      const currentToken = auth.token();
      if (!currentToken) return throwError(() => err);

      const retryWithToken = (jwt: string) =>
        next(req.clone({ setHeaders: { Authorization: `Bearer ${jwt}` } })).pipe(
          catchError((retryError) => {
            if (retryError.status === 401 && auth.token() === jwt) auth.expireSession();
            return throwError(() => retryError);
          }),
        );

      if (currentToken !== requestToken) return retryWithToken(currentToken);

      return auth.refreshSession().pipe(
        switchMap((jwt) => retryWithToken(auth.token() ?? jwt)),
      );
    }),
  );
};
