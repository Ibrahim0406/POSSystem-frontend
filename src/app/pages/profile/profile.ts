import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { AuthService } from '../../core/auth.service';
import { apiErrorMessage } from '../../core/api-error-message';
import {
  apiFieldError,
  applyApiValidationErrors,
  notBlankValidator,
} from '../../core/api-validation';
import { ProfileService } from '../../core/profile.service';
import { TranslatePipe } from '../../core/translate.pipe';

@Component({
  selector: 'app-profile',
  imports: [
    ReactiveFormsModule,
    HlmButtonImports,
    HlmCardImports,
    HlmInputImports,
    HlmLabelImports,
    TranslatePipe,
  ],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Profile implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly profileApi = inject(ProfileService);

  readonly isStoreAdmin = computed(() => this.auth.role() === 'STORE_ADMIN');
  readonly profileLoading = signal(true);
  readonly profileLoaded = signal(false);
  readonly profileSaving = signal(false);
  readonly profileEmail = signal('');
  readonly profileError = signal('');
  readonly profileSuccess = signal('');
  readonly storeLoading = signal(false);
  readonly storeLoaded = signal(false);
  readonly storeSaving = signal(false);
  readonly storeError = signal('');
  readonly storeSuccess = signal('');

  readonly profileForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(255), notBlankValidator]],
    phone: ['', [Validators.maxLength(255)]],
  });

  readonly storeForm = this.fb.nonNullable.group({
    brand: ['', [Validators.required, Validators.maxLength(255), notBlankValidator]],
    description: ['', [Validators.maxLength(255)]],
    storeType: ['', [Validators.maxLength(255)]],
    contact: this.fb.nonNullable.group({
      address: ['', [Validators.maxLength(255)]],
      phone: ['', [Validators.maxLength(255)]],
      email: ['', [Validators.maxLength(255), Validators.email]],
    }),
  });

  ngOnInit(): void {
    this.loadProfile();
    if (this.isStoreAdmin()) this.loadStore();
  }

  fieldError(form: 'profile' | 'store', path: string): string | null {
    const control = form === 'profile' ? this.profileForm.get(path) : this.storeForm.get(path);
    return apiFieldError(control, !!control?.touched);
  }

  loadProfile(): void {
    this.profileLoading.set(true);
    this.profileError.set('');
    this.profileApi.getProfile().subscribe({
      next: (profile) => {
        this.profileForm.patchValue({
          fullName: profile.fullName,
          phone: profile.phone ?? '',
        });
        this.profileEmail.set(profile.email);
        this.profileLoaded.set(true);
        this.profileLoading.set(false);
      },
      error: (error: unknown) => {
        this.profileError.set(apiErrorMessage(error, 'Unable to load your profile. Try again.'));
        this.profileLoading.set(false);
      },
    });
  }

  saveProfile(): void {
    if (this.profileSaving()) return;
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    const value = this.profileForm.getRawValue();
    this.profileSaving.set(true);
    this.profileError.set('');
    this.profileSuccess.set('');
    this.profileApi
      .updateProfile({ fullName: value.fullName.trim(), phone: value.phone.trim() })
      .subscribe({
        next: () => {
          this.auth.updateCurrentUserName(value.fullName.trim());
          this.profileSuccess.set('Profile saved.');
          this.profileSaving.set(false);
        },
        error: (error: unknown) => {
          const validation = applyApiValidationErrors(this.profileForm, error);
          this.profileError.set(
            validation.handled
              ? validation.message
              : apiErrorMessage(error, 'Unable to save your profile. Try again.'),
          );
          this.profileSaving.set(false);
        },
      });
  }

  loadStore(): void {
    if (!this.isStoreAdmin()) return;
    this.storeLoading.set(true);
    this.storeError.set('');
    this.profileApi.getStore().subscribe({
      next: (store) => {
        this.storeForm.patchValue({
          brand: store.brand,
          description: store.description ?? '',
          storeType: store.storeType ?? '',
          contact: {
            address: store.contact?.address ?? '',
            phone: store.contact?.phone ?? '',
            email: store.contact?.email ?? '',
          },
        });
        this.storeLoaded.set(true);
        this.storeLoading.set(false);
      },
      error: (error: unknown) => {
        this.storeError.set(
          apiErrorMessage(error, 'Unable to load your store details. Try again.'),
        );
        this.storeLoading.set(false);
      },
    });
  }

  saveStore(): void {
    if (!this.isStoreAdmin() || this.storeSaving()) return;
    if (this.storeForm.invalid) {
      this.storeForm.markAllAsTouched();
      return;
    }

    const value = this.storeForm.getRawValue();
    this.storeSaving.set(true);
    this.storeError.set('');
    this.storeSuccess.set('');
    this.profileApi
      .updateStore({
        brand: value.brand.trim(),
        description: value.description.trim(),
        storeType: value.storeType.trim(),
        contact: {
          address: value.contact.address.trim(),
          phone: value.contact.phone.trim(),
          email: value.contact.email.trim(),
        },
      })
      .subscribe({
        next: () => {
          this.storeSuccess.set('Store details saved.');
          this.storeSaving.set(false);
        },
        error: (error: unknown) => {
          const validation = applyApiValidationErrors(this.storeForm, error);
          this.storeError.set(
            validation.handled
              ? validation.message
              : apiErrorMessage(error, 'Unable to save your store details. Try again.'),
          );
          this.storeSaving.set(false);
        },
      });
  }
}
