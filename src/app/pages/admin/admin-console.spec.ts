import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AdminService } from '../../core/admin.service';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { AdminConsole } from './admin-console';

describe('AdminConsole permissions UI', () => {
  const store = {
    id: 8,
    name: 'Corner Shop',
    status: 'ACTIVE' as const,
    createdAt: '2026-01-01T00:00:00Z',
  };
  const user = {
    id: 9,
    fullName: 'Alex Morgan',
    email: 'alex@example.com',
    role: 'ROLE_STORE_MANAGER' as const,
    status: 'ACTIVE' as const,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminConsole],
      providers: [
        {
          provide: AdminService,
          useValue: {
            getDashboard: () =>
              of({
                stores: 1,
                storesByStatus: {},
                users: 1,
                usersByRole: {},
                openSupportReports: 0,
              }),
            getStores: () => of([store]),
            getBranches: () => of([]),
            getUsers: () => of([user]),
          },
        },
        {
          provide: AuthService,
          useValue: {
            isAdmin: computed(() => true),
            user: () => ({ id: 1, role: 'ROLE_ADMIN' }),
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.inject(LanguageService).setLanguage('en');
  });

  it('does not offer store or branch creation to platform admins', () => {
    const fixture = TestBed.createComponent(AdminConsole);
    fixture.componentInstance.selectSection('stores');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).not.toContain('Add store');
    expect(text).not.toContain('Add branch');
    expect(text).toContain('Branches');
  });

  it('translates dashboard status and role labels to Bosnian', () => {
    const fixture = TestBed.createComponent(AdminConsole);
    fixture.componentInstance.dashboard.set({
      stores: 4,
      storesByStatus: { ACTIVE: 1, SUSPENDED: 1, BLOCKED: 1, PENDING: 1 },
      users: 5,
      usersByRole: {
        ROLE_ADMIN: 1,
        ROLE_STORE_ADMIN: 1,
        ROLE_STORE_MANAGER: 1,
        ROLE_BRANCH_MANAGER: 1,
        ROLE_BRANCH_CASHIER: 1,
      },
      openSupportReports: 0,
    });
    TestBed.inject(LanguageService).setLanguage('bs');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Aktivne');
    expect(text).toContain('Suspendovane');
    expect(text).toContain('Blokirane');
    expect(text).toContain('Na čekanju');
    expect(text).toContain('Administrator');
    expect(text).toContain('Administrator prodavnice');
    expect(text).toContain('Menadžer prodavnice');
    expect(text).toContain('Menadžer poslovnice');
    expect(text).toContain('Blagajnik poslovnice');
  });

  it('shows existing user roles without controls to change them', () => {
    const fixture = TestBed.createComponent(AdminConsole);
    fixture.componentInstance.selectSection('users');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[aria-label^="Change role for"]')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('tbody select').length).toBe(0);
    expect(fixture.nativeElement.textContent).not.toContain('Save role');
    expect(fixture.nativeElement.textContent).toContain('Store Manager');
  });
});
