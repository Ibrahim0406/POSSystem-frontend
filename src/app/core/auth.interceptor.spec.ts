import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let auth: AuthService;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('cms_jwt', 'test-jwt');
    localStorage.setItem('cms_refresh_token', 'test-refresh-token');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('adds Bearer JWT to API requests', () => {
    client.get('/api/orders').subscribe();

    const request = http.expectOne('/api/orders');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-jwt');
    request.flush([]);
  });

  it('does not add the bearer token to auth endpoints', () => {
    client.post('/auth/signin', {}).subscribe();

    const request = http.expectOne('/auth/signin');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });

  it('does not send protected requests when no JWT is available', () => {
    auth.expireSession();
    let status = 0;
    client
      .get('/api/orders')
      .subscribe({ error: (error: { status: number }) => (status = error.status) });

    http.expectNone('/api/orders');
    expect(status).toBe(401);
  });

  it('refreshes after a 401, persists rotated tokens, and retries once', () => {
    client.get('/api/orders').subscribe();
    http
      .expectOne('/api/orders')
      .flush({}, { status: 401, statusText: 'Unauthorized' });

    const refresh = http.expectOne('/auth/refresh');
    expect(refresh.request.body).toEqual({ refreshToken: 'test-refresh-token' });
    refresh.flush({ jwt: 'refreshed-jwt', refreshToken: 'rotated-refresh-token' });

    const retry = http.expectOne('/api/orders');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer refreshed-jwt');
    retry.flush([]);

    expect(auth.token()).toBe('refreshed-jwt');
    expect(localStorage.getItem('cms_jwt')).toBe('refreshed-jwt');
    expect(localStorage.getItem('cms_refresh_token')).toBe('rotated-refresh-token');
    http.expectNone('/auth/refresh');
  });

  it('shares one refresh request between concurrent 401 responses', () => {
    client.get('/api/orders/1').subscribe();
    client.get('/api/orders/2').subscribe();
    const initialRequests = http.match((request) => request.url.startsWith('/api/orders/'));
    expect(initialRequests).toHaveLength(2);
    initialRequests[0].flush({}, { status: 401, statusText: 'Unauthorized' });
    initialRequests[1].flush({}, { status: 401, statusText: 'Unauthorized' });

    const refresh = http.expectOne('/auth/refresh');
    refresh.flush({ jwt: 'refreshed-jwt', refreshToken: 'rotated-refresh-token' });

    const retries = http.match((request) => request.url.startsWith('/api/orders/'));
    expect(retries).toHaveLength(2);
    expect(retries.map((request) => request.request.headers.get('Authorization'))).toEqual([
      'Bearer refreshed-jwt',
      'Bearer refreshed-jwt',
    ]);
    retries.forEach((request) => request.flush([]));
    http.expectNone('/auth/refresh');
  });

  it('clears the session and redirects when refreshing fails', () => {
    let failed = false;
    client.get('/api/orders').subscribe({ error: () => (failed = true) });
    http
      .expectOne('/api/orders')
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    http
      .expectOne('/auth/refresh')
      .flush({}, { status: 401, statusText: 'Unauthorized' });

    http.expectNone('/api/orders');
    expect(failed).toBe(true);
    expect(auth.isLoggedIn()).toBe(false);
    expect(localStorage.getItem('cms_jwt')).toBeNull();
    expect(localStorage.getItem('cms_refresh_token')).toBeNull();
  });

  it('does not refresh or retry a retried request that still returns 401', () => {
    let failed = false;
    client.get('/api/orders').subscribe({ error: () => (failed = true) });
    http
      .expectOne('/api/orders')
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    http
      .expectOne('/auth/refresh')
      .flush({ jwt: 'refreshed-jwt', refreshToken: 'rotated-refresh-token' });
    http
      .expectOne('/api/orders')
      .flush({}, { status: 401, statusText: 'Unauthorized' });

    http.expectNone('/auth/refresh');
    http.expectNone('/api/orders');
    expect(failed).toBe(true);
    expect(auth.isLoggedIn()).toBe(false);
  });

  it('retries with a newer session token instead of refreshing the old session', () => {
    client.get('/api/orders').subscribe();
    const protectedRequest = http.expectOne('/api/orders');

    auth.login('user@example.com', 'password').subscribe();
    http.expectOne('/auth/signin').flush({
      jwt: 'new-session-jwt',
      refreshToken: 'new-refresh-token',
      user: { id: 1, fullName: 'User', email: 'user@example.com', role: 'ADMIN' },
    });
    protectedRequest.flush({}, { status: 401, statusText: 'Unauthorized' });

    const retry = http.expectOne('/api/orders');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new-session-jwt');
    retry.flush([]);
    http.expectNone('/auth/refresh');
  });
});
