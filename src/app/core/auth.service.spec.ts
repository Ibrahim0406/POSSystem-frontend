import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { SignupRequest } from './models';

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('sends the owner and store signup payload without creating an authenticated session', () => {
    const request: SignupRequest = {
      ownerFullName: 'Vlasnik Prodavnice',
      ownerEmail: 'vlasnik@example.com',
      ownerPassword: 'sigurnaLozinka123',
      ownerPhone: '061123456',
      storeBrand: 'Moja Prodavnica',
      storeDescription: 'Maloprodajna prodavnica',
      storeType: 'Retail',
      contact: {
        address: 'Adresa 1',
        phone: '061123456',
        email: 'prodavnica@example.com',
      },
    };

    auth.signup(request).subscribe();

    const signupRequest = http.expectOne('/auth/signup');
    expect(signupRequest.request.method).toBe('POST');
    expect(signupRequest.request.body).toEqual(request);
    expect('role' in signupRequest.request.body).toBe(false);
    signupRequest.flush(
      {
        emailVerificationRequired: true,
        storeStatus: 'PENDING',
      },
      { status: 201, statusText: 'Created' },
    );

    expect(auth.isLoggedIn()).toBe(false);
    expect(auth.token()).toBeNull();
    expect(auth.storeStatus()).toBeNull();
    expect(localStorage.getItem('cms_jwt')).toBeNull();
    expect(localStorage.getItem('cms_store_status')).toBeNull();
  });

  it('posts the confirmation token without persisting it', () => {
    auth.confirmEmail('one-time-confirmation-token').subscribe();
    const request = http.expectOne('/auth/confirm-email');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ token: 'one-time-confirmation-token' });
    request.flush({ message: 'Email confirmed.' });

    expect(localStorage.getItem('one-time-confirmation-token')).toBeNull();
    expect(auth.isLoggedIn()).toBe(false);
  });

  it('resends email confirmation using only the submitted email', () => {
    auth.resendConfirmation('owner@example.com').subscribe();
    const request = http.expectOne('/auth/resend-confirmation');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'owner@example.com' });
    request.flush({ message: 'If this account exists, an email was sent.' });
  });

  it('requests and confirms password resets with the supplied payloads', () => {
    auth.requestPasswordReset('owner@example.com').subscribe();
    const requestReset = http.expectOne('/auth/password-reset/request');
    expect(requestReset.request.method).toBe('POST');
    expect(requestReset.request.body).toEqual({ email: 'owner@example.com' });
    requestReset.flush({ message: 'If this account exists, an email was sent.' });

    auth.confirmPasswordReset('one-time-reset-token', 'newpassword123').subscribe();
    const confirmReset = http.expectOne('/auth/password-reset/confirm');
    expect(confirmReset.request.method).toBe('POST');
    expect(confirmReset.request.body).toEqual({
      token: 'one-time-reset-token',
      newPassword: 'newpassword123',
    });
    confirmReset.flush({ message: 'Password updated.' });

    expect(auth.isLoggedIn()).toBe(false);
    expect(localStorage.getItem('one-time-reset-token')).toBeNull();
  });

  it('routes a successful pending login to the store status page', () => {
    auth.login('owner@example.com', 'password').subscribe();
    http.expectOne('/auth/signin').flush({
      jwt: 'pending-token',
      refreshToken: 'pending-refresh-token',
      expiresIn: 900,
      refreshTokenExpiresAt: '2027-01-01T00:00:00Z',
      storeStatus: 'PENDING',
      user: {
        id: 1,
        fullName: 'Pending Owner',
        email: 'owner@example.com',
        role: 'STORE_ADMIN',
      },
    });

    expect(auth.isLoggedIn()).toBe(true);
    expect(auth.storeStatus()).toBe('PENDING');
    expect(auth.homeRoute()).toBe('/store-status');
    expect(localStorage.getItem('cms_jwt')).toBe('pending-token');
    expect(localStorage.getItem('cms_refresh_token')).toBe('pending-refresh-token');
  });

  it('updates the cached user name after a profile change without changing account scope', () => {
    auth.login('owner@example.com', 'password').subscribe();
    http.expectOne('/auth/signin').flush({
      jwt: 'profile-token',
      user: {
        id: 8,
        fullName: 'Old Name',
        email: 'owner@example.com',
        role: 'STORE_ADMIN',
        storeId: 3,
      },
    });

    auth.updateCurrentUserName('New Name');

    expect(auth.user()).toEqual({
      id: 8,
      fullName: 'New Name',
      email: 'owner@example.com',
      role: 'STORE_ADMIN',
      storeId: 3,
    });
    expect(JSON.parse(localStorage.getItem('cms_user') ?? '{}').fullName).toBe('New Name');
  });

  it('routes a blocked tenant account to the store status page', () => {
    auth.login('blocked@example.com', 'password').subscribe();
    http.expectOne('/auth/signin').flush({
      jwt: 'blocked-token',
      storeStatus: 'BLOCKED',
      user: {
        id: 8,
        fullName: 'Blocked Manager',
        email: 'blocked@example.com',
        role: 'ROLE_STORE_MANAGER',
        storeId: 9,
      },
    });

    expect(auth.homeRoute()).toBe('/store-status');
  });

  it('routes an active store administrator to the store workspace without relying on client storeId', () => {
    auth.login('owner@example.com', 'password').subscribe();
    http.expectOne('/auth/signin').flush({
      jwt: 'owner-token',
      storeStatus: 'ACTIVE',
      user: {
        id: 4,
        fullName: 'Store Owner',
        email: 'owner@example.com',
        role: 'ROLE_STORE_ADMIN',
      },
    });

    expect(auth.homeRoute()).toBe('/store-dashboard');
    expect(auth.canAccessCustomers()).toBe(true);
    expect(auth.canCreateCustomers()).toBe(false);
  });

  it('keeps a platform administrator on the admin route when storeStatus is absent', () => {
    auth.login('admin@example.com', 'password').subscribe();
    http.expectOne('/auth/signin').flush({
      jwt: 'admin-token',
      user: {
        id: 1,
        fullName: 'Platform Admin',
        email: 'admin@example.com',
        role: 'ROLE_ADMIN',
      },
    });

    expect(auth.storeStatus()).toBeNull();
    expect(auth.homeRoute()).toBe('/admin');
    expect(auth.canCreateCustomers()).toBe(false);
  });

  it('uses the branch role and assignment instead of storeStatus to choose POS access', () => {
    auth.login('cashier@example.com', 'password').subscribe();
    http.expectOne('/auth/signin').flush({
      jwt: 'cashier-token',
      user: {
        id: 2,
        fullName: 'Branch Cashier',
        email: 'cashier@example.com',
        role: 'ROLE_BRANCH_CASHIER',
        branchId: 7,
      },
    });

    expect(auth.storeStatus()).toBeNull();
    expect(auth.canViewBranchOrders()).toBe(true);
    expect(auth.canRefund()).toBe(true);
    expect(auth.canAccessCustomers()).toBe(true);
    expect(auth.canCreateCustomers()).toBe(true);
    expect(auth.homeRoute()).toBe('/cashier');
  });

  it('routes an unassigned tenant account to an access message, not POS', () => {
    auth.login('unassigned@example.com', 'password').subscribe();
    http.expectOne('/auth/signin').flush({
      jwt: 'unassigned-token',
      user: {
        id: 3,
        fullName: 'Unassigned User',
        email: 'unassigned@example.com',
        role: 'ROLE_STORE_MANAGER',
      },
    });

    expect(auth.storeStatus()).toBeNull();
    expect(auth.homeRoute()).toBe('/account-access');
    expect(auth.canCreateCustomers()).toBe(false);
  });

  it('routes store managers to the store workspace with store scope', () => {
    auth.login('manager@example.com', 'password').subscribe();
    http.expectOne('/auth/signin').flush({
      jwt: 'manager-token',
      storeStatus: 'ACTIVE',
      user: {
        id: 5,
        fullName: 'Store Manager',
        email: 'manager@example.com',
        role: 'ROLE_STORE_MANAGER',
        storeId: 9,
      },
    });

    expect(auth.homeRoute()).toBe('/store-dashboard');
    expect(auth.canCreateCustomers()).toBe(false);
  });

  it('routes branch managers to the branch workspace with branch scope', () => {
    auth.login('branch-manager@example.com', 'password').subscribe();
    http.expectOne('/auth/signin').flush({
      jwt: 'branch-manager-token',
      storeStatus: 'ACTIVE',
      user: {
        id: 6,
        fullName: 'Branch Manager',
        email: 'branch-manager@example.com',
        role: 'ROLE_BRANCH_MANAGER',
        branchId: 7,
        storeId: 9,
      },
    });

    expect(auth.homeRoute()).toBe('/store-dashboard');
    expect(auth.canCreateCustomers()).toBe(true);
  });

  it('logout clears auth keys and tenant-scoped localStorage state', () => {
    auth.login('owner@example.com', 'password').subscribe();
    http.expectOne('/auth/signin').flush({
      jwt: 'token',
      refreshToken: 'refresh-token',
      user: {
        id: 1,
        fullName: 'Owner',
        email: 'owner@example.com',
        role: 'STORE_ADMIN',
      },
    });
    localStorage.setItem('cms_store_status', 'ACTIVE');
    localStorage.setItem('cms_cart', 'tenant-data');
    auth.logout();

    const logoutRequest = http.expectOne('/auth/logout');
    expect(logoutRequest.request.body).toEqual({ refreshToken: 'refresh-token' });
    expect(auth.isLoggedIn()).toBe(true);
    logoutRequest.flush({});

    expect(localStorage.getItem('cms_jwt')).toBeNull();
    expect(localStorage.getItem('cms_refresh_token')).toBeNull();
    expect(localStorage.getItem('cms_user')).toBeNull();
    expect(localStorage.getItem('cms_store_status')).toBeNull();
    expect(localStorage.getItem('cms_cart')).toBeNull();
    expect(auth.isLoggedIn()).toBe(false);
  });
});
