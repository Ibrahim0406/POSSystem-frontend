import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { TranslatePipe } from '../../core/translate.pipe';
import { AuthService } from '../../core/auth.service';
import { authApiMessage, authErrorMessage } from '../../core/auth-error-message';
import {
  apiFieldError,
  applyApiValidationErrors,
  notBlankValidator,
} from '../../core/api-validation';
import { apiErrorMessage } from '../../core/api-error-message';

@Component({
  selector: 'app-signup',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    HlmButtonImports,
    HlmCardImports,
    HlmInputImports,
    HlmLabelImports,
    TranslatePipe,
  ],
  templateUrl: './signup.html',
  styleUrl: './signup.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Signup {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);

  readonly loading = signal(false);
  readonly error = signal('');
  readonly submitted = signal(false);
  readonly form = this.fb.nonNullable.group({
    ownerFullName: ['', [Validators.required, notBlankValidator]],
    ownerEmail: ['', [Validators.required, Validators.email]],
    ownerPassword: ['', [Validators.required, Validators.minLength(8)]],
    ownerPhone: ['', [Validators.required, notBlankValidator]],
    storeBrand: ['', [Validators.required, notBlankValidator]],
    storeDescription: ['', [Validators.required, notBlankValidator]],
    storeType: ['', [Validators.required, notBlankValidator]],
    contact: this.fb.nonNullable.group({
      address: ['', [Validators.required, notBlankValidator]],
      phone: ['', [Validators.required, notBlankValidator]],
      email: ['', [Validators.required, Validators.email]],
    }),
  });

  hasError(controlPath: string): boolean {
    return !!this.fieldError(controlPath);
  }

  fieldError(controlPath: string): string | null {
    const control = this.form.get(controlPath);
    return apiFieldError(control, !!control?.touched);
  }

  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.error.set('');
    this.auth.signup(this.form.getRawValue()).subscribe({
      next: () => {
        this.loading.set(false);
        this.submitted.set(true);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        const validation = applyApiValidationErrors(this.form, err);
        const status =
          typeof err === 'object' &&
          err !== null &&
          'status' in err &&
          typeof err.status === 'number'
            ? err.status
            : 0;
        this.error.set(
          validation.handled
            ? validation.message
            : authApiMessage(err, apiErrorMessage(err, authErrorMessage(status))),
        );
      },
    });
  }
}
