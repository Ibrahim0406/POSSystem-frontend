import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { StoreProfile, StoreProfileUpdate, UserProfile, UserProfileUpdate } from './profile.models';

@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);

  getProfile() {
    return this.http.get<UserProfile>('/api/user/profile');
  }

  updateProfile(profile: UserProfileUpdate) {
    return this.http.put<void>('/api/user/profile', profile);
  }

  getStore() {
    return this.http.get<StoreProfile>('/api/store/me');
  }

  updateStore(store: StoreProfileUpdate) {
    return this.http.put<void>('/api/store/me', store);
  }
}
