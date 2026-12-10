import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProfileService } from './profile.service';

describe('ProfileService', () => {
  let api: ProfileService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ProfileService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the self-profile endpoints and only accepts editable profile fields', () => {
    api.getProfile().subscribe();
    const getRequest = http.expectOne('/api/user/profile');
    expect(getRequest.request.method).toBe('GET');
    getRequest.flush({ id: 8, fullName: 'Amina', email: 'amina@example.com', phone: '' });

    const profile = { fullName: 'Amina H.', phone: '061123456' };
    api.updateProfile(profile).subscribe();
    const putRequest = http.expectOne('/api/user/profile');
    expect(putRequest.request.method).toBe('PUT');
    expect(putRequest.request.body).toEqual(profile);
    expect(Object.keys(putRequest.request.body).sort()).toEqual(['fullName', 'phone']);
    putRequest.flush(null);
  });

  it('uses the current-store endpoints without sending store identifiers', () => {
    api.getStore().subscribe();
    const getRequest = http.expectOne('/api/store/me');
    expect(getRequest.request.method).toBe('GET');
    getRequest.flush({ id: 4, brand: 'Market', description: '', storeType: 'Retail' });

    const store = {
      brand: 'Market Plus',
      description: 'Groceries',
      storeType: 'Retail',
      contact: { address: 'Main St', phone: '061123456', email: 'info@example.com' },
    };
    api.updateStore(store).subscribe();
    const putRequest = http.expectOne('/api/store/me');
    expect(putRequest.request.method).toBe('PUT');
    expect(putRequest.request.body).toEqual(store);
    expect('id' in putRequest.request.body).toBe(false);
    expect('storeId' in putRequest.request.body).toBe(false);
    putRequest.flush(null);
  });
});
