import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { ProfileService } from '../../core/profile.service';
import { Profile } from './profile';

const userProfile = {
  id: 8,
  fullName: 'Amina Hadzic',
  email: 'amina@example.com',
  phone: '061123456',
};

const storeProfile = {
  id: 4,
  brand: 'Market',
  description: 'Groceries',
  storeType: 'Retail',
  contact: { address: 'Main St', phone: '061123456', email: 'info@example.com' },
};

async function createPage(
  role: string,
  overrides: Partial<ProfileService> = {},
): Promise<{ fixture: ComponentFixture<Profile>; page: Profile }> {
  const service = {
    getProfile: vi.fn().mockReturnValue(of(userProfile)),
    updateProfile: vi.fn().mockReturnValue(of(void 0)),
    getStore: vi.fn().mockReturnValue(of(storeProfile)),
    updateStore: vi.fn().mockReturnValue(of(void 0)),
    ...overrides,
  };
  await TestBed.configureTestingModule({
    imports: [Profile],
    providers: [
      {
        provide: AuthService,
        useValue: { role: () => role, updateCurrentUserName: vi.fn() },
      },
      { provide: ProfileService, useValue: service },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(Profile);
  fixture.detectChanges();
  return { fixture, page: fixture.componentInstance };
}

describe('Profile', () => {
  it.each(['ADMIN', 'STORE_ADMIN', 'STORE_MANAGER', 'BRANCH_MANAGER', 'BRANCH_CASHIER'])(
    'loads and displays the personal profile for %s',
    async (role) => {
      const { fixture, page } = await createPage(role);
      const content = fixture.nativeElement as HTMLElement;

      expect(page.profileLoaded()).toBe(true);
      expect((content.querySelector('#profile-email') as HTMLInputElement).value).toBe(
        'amina@example.com',
      );
      expect(content.querySelector('#profile-full-name')).not.toBeNull();
      expect(content.querySelector('#store-brand') !== null).toBe(role === 'STORE_ADMIN');
    },
  );

  it('sends only editable profile fields', async () => {
    const updateProfile = vi.fn().mockReturnValue(of(void 0));
    const { page } = await createPage('BRANCH_CASHIER', { updateProfile });
    page.profileForm.setValue({ fullName: ' Amina New ', phone: ' 061987654 ' });

    page.saveProfile();

    expect(updateProfile).toHaveBeenCalledWith({ fullName: 'Amina New', phone: '061987654' });
  });

  it('loads and saves store details only for the store admin', async () => {
    const updateStore = vi.fn().mockReturnValue(of(void 0));
    const { page } = await createPage('STORE_ADMIN', { updateStore });
    page.storeForm.setValue({
      brand: ' New Market ',
      description: ' Local groceries ',
      storeType: ' Retail ',
      contact: { address: ' Main St ', phone: ' 061123456 ', email: 'info@example.com' },
    });

    page.saveStore();

    expect(updateStore).toHaveBeenCalledWith({
      brand: 'New Market',
      description: 'Local groceries',
      storeType: 'Retail',
      contact: { address: 'Main St', phone: '061123456', email: 'info@example.com' },
    });
  });

  it('displays API errors in the profile UI', async () => {
    const { fixture, page } = await createPage('BRANCH_CASHIER', {
      getProfile: vi.fn().mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 }))),
    });
    expect(page.profileError()).toBe('You do not have permission to perform this action.');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'You do not have permission to perform this action.',
    );
  });

  it('maps API validation errors to profile fields', async () => {
    const updateProfile = vi.fn().mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { errors: { fullName: ['Name is required.'] } },
          }),
      ),
    );
    const editablePage = await createPage('BRANCH_CASHIER', { updateProfile });
    editablePage.page.profileForm.setValue({ fullName: 'Amina', phone: '' });
    editablePage.page.saveProfile();

    expect(editablePage.page.fieldError('profile', 'fullName')).toBe('Name is required.');
  });
});
