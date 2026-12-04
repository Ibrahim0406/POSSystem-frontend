import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { AuthService } from '../../core/auth.service';
import { authApiMessage, authResponseMessage } from '../../core/auth-error-message';
import { apiFieldError, applyApiValidationErrors } from '../../core/api-validation';
import { apiErrorMessage } from '../../core/api-error-message';
import { TranslatePipe } from '../../core/translate.pipe';

@Component({
  selector: 'app-reset-password',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    HlmButtonImports,
    HlmCardImports,
    HlmInputImports,
    HlmLabelImports,
    TranslatePipe,
  ],
  template: `
    <main class="auth-page">
      <hlm-card class="auth-card" aria-labelledby="reset-title">
        <hlm-card-header>
          <h1 hlmCardTitle id="reset-title">{{ 'Set a new password' | t }}</h1>
          <p hlmCardDescription>{{ 'Choose a password with at least 8 characters.' | t }}</p>
        </hlm-card-header>
        <div hlmCardContent>
          @if (success()) {
            <p role="status">{{ message() | t }}</p>
            <a hlmBtn routerLink="/login">{{ 'Go to sign in' | t }}</a>
          } @else if (!hasToken) {
            <p class="form-error" role="alert">{{ message() | t }}</p>
          } @else {
            <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
              <div class="field">
                <label hlmLabel for="new-password">{{ 'New password' | t }}</label>
                <input
                  id="new-password"
                  type="password"
                  hlmInput
                  formControlName="newPassword"
                  autocomplete="new-password"
                  required
                  [attr.aria-invalid]="hasError('newPassword')"
                  [attr.aria-describedby]="hasError('newPassword') ? 'new-password-error' : null"
                />
                @if (hasError('newPassword')) {
                  <span id="new-password-error" class="form-error">{{
                    fieldError('newPassword')
                  }}</span>
                }
              </div>
              <div class="field">
                <label hlmLabel for="confirm-password">{{ 'Confirm password' | t }}</label>
                <input
                  id="confirm-password"
                  type="password"
                  hlmInput
                  formControlName="confirmPassword"
                  autocomplete="new-password"
                  required
                  [attr.aria-invalid]="
                    hasError('confirmPassword') || form.hasError('passwordMismatch')
                  "
                  [attr.aria-describedby]="
                    hasError('confirmPassword') || form.hasError('passwordMismatch')
                      ? 'confirm-password-error'
                      : null
                  "
                />
                @if (
                  hasError('confirmPassword') ||
                  (form.controls.confirmPassword.touched && form.hasError('passwordMismatch'))
                ) {
                  <span id="confirm-password-error" class="form-error">{{
                    fieldError('confirmPassword') ||
                      (form.hasError('passwordMismatch') ? ('Passwords do not match.' | t) : '')
                  }}</span>
                }
              </div>
              <button hlmBtn type="submit" [disabled]="loading()">
                {{ (loading() ? 'Saving…' : 'Reset password') | t }}
              </button>
              @if (error()) {
                <p class="form-error" role="alert">{{ error() | t }}</p>
              }
            </form>
          }
        </div>
      </hlm-card>
    </main>
  `,
  styles: `
    .auth-page {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      background: var(--background);
    }
    .auth-card {
      width: min(100%, 448px);
    }
    .field {
      display: grid;
      gap: 8px;
      margin-bottom: 16px;
    }
    .form-error {
      color: var(--destructive);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPassword {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly token = this.route.snapshot.queryParamMap.get('token');
  readonly hasToken = !!this.token;
  readonly loading = signal(false);
  readonly success = signal(false);
  readonly message = signal('This reset link is missing its token.');
  readonly error = signal('');
  readonly form = this.fb.nonNullable.group(
    {
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', Validators.required],
    },
    {
      validators: (group) =>
        group.get('newPassword')?.value === group.get('confirmPassword')?.value
          ? null
          : { passwordMismatch: true },
    },
  );

  hasError(controlName: 'newPassword' | 'confirmPassword'): boolean {
    return !!this.fieldError(controlName);
  }

  fieldError(controlName: 'newPassword' | 'confirmPassword'): string | null {
    const control = this.form.controls[controlName];
    return apiFieldError(control, control.touched);
  }

  submit(): void {
    if (!this.token || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.auth.confirmPasswordReset(this.token, this.form.controls.newPassword.value).subscribe({
      next: (response) => {
        this.loading.set(false);
        this.success.set(true);
        this.message.set(
          authResponseMessage(response, 'Your password has been reset. You can now sign in.'),
        );
      },
      error: (error: unknown) => {
        this.loading.set(false);
        const validation = applyApiValidationErrors(this.form, error);
        this.error.set(
          validation.handled
            ? validation.message
            : authApiMessage(
                error,
                apiErrorMessage(
                  error,
                  'This reset link is invalid, expired, or has already been used.',
                ),
              ),
        );
      },
    });
  }
}
