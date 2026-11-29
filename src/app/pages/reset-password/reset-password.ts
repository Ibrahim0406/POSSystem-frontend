import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { AuthService } from '../../core/auth.service';
import { authApiMessage, authResponseMessage } from '../../core/auth-error-message';

@Component({
  selector: 'app-reset-password',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    HlmButtonImports,
    HlmCardImports,
    HlmInputImports,
    HlmLabelImports,
  ],
  template: `
    <main class="auth-page">
      <hlm-card class="auth-card" aria-labelledby="reset-title">
        <hlm-card-header>
          <h1 hlmCardTitle id="reset-title">Set a new password</h1>
          <p hlmCardDescription>Choose a password with at least 8 characters.</p>
        </hlm-card-header>
        <div hlmCardContent>
          @if (success()) {
            <p role="status">{{ message() }}</p>
            <a hlmBtn routerLink="/login">Go to sign in</a>
          } @else if (!hasToken) {
            <p class="form-error" role="alert">{{ message() }}</p>
          } @else {
            <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
              <div class="field">
                <label hlmLabel for="new-password">New password</label>
                <input
                  id="new-password"
                  type="password"
                  hlmInput
                  formControlName="newPassword"
                  autocomplete="new-password"
                  required
                />
                @if (
                  form.controls.newPassword.touched &&
                  form.controls.newPassword.hasError('minlength')
                ) {
                  <span class="form-error">Password must be at least 8 characters.</span>
                }
              </div>
              <div class="field">
                <label hlmLabel for="confirm-password">Confirm password</label>
                <input
                  id="confirm-password"
                  type="password"
                  hlmInput
                  formControlName="confirmPassword"
                  autocomplete="new-password"
                  required
                />
                @if (form.controls.confirmPassword.touched && form.hasError('passwordMismatch')) {
                  <span class="form-error">Passwords do not match.</span>
                }
              </div>
              <button hlmBtn type="submit" [disabled]="form.invalid || loading()">
                {{ loading() ? 'Saving…' : 'Reset password' }}
              </button>
              @if (error()) {
                <p class="form-error" role="alert">{{ error() }}</p>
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
        this.error.set(
          authApiMessage(error, 'This reset link is invalid, expired, or has already been used.'),
        );
      },
    });
  }
}
