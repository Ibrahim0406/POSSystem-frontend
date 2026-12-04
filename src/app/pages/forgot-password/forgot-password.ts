import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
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
  selector: 'app-forgot-password',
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
      <hlm-card class="auth-card" aria-labelledby="forgot-title">
        <hlm-card-header>
          <h1 hlmCardTitle id="forgot-title">{{ 'Forgot password?' | t }}</h1>
          <p hlmCardDescription>
            {{
              'Enter your email and we’ll send password reset instructions if an account matches.'
                | t
            }}
          </p>
        </hlm-card-header>
        <div hlmCardContent>
          <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="field">
              <label hlmLabel for="reset-request-email">{{ 'Email' | t }}</label>
              <input
                id="reset-request-email"
                type="email"
                hlmInput
                formControlName="email"
                autocomplete="email"
                required
                [attr.aria-invalid]="hasEmailError()"
                [attr.aria-describedby]="hasEmailError() ? 'forgot-email-error' : null"
              />
            </div>
            @if (hasEmailError()) {
              <p id="forgot-email-error" class="form-error">{{ emailError() | t }}</p>
            }
            <button hlmBtn type="submit" [disabled]="loading()">
              {{ (loading() ? 'Sending…' : 'Send reset link') | t }}
            </button>
            @if (message()) {
              <p role="status">{{ message() | t }}</p>
            }
            @if (error()) {
              <p class="form-error" role="alert">{{ error() | t }}</p>
            }
          </form>
        </div>
        <hlm-card-footer><a routerLink="/login">{{ 'Back to sign in' | t }}</a></hlm-card-footer>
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
export class ForgotPassword {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  readonly loading = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  emailError(): string | null {
    const control = this.form.controls.email;
    return apiFieldError(control, control.touched);
  }

  hasEmailError(): boolean {
    return !!this.emailError();
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.message.set('');
    this.error.set('');
    this.auth.requestPasswordReset(this.form.controls.email.value).subscribe({
      next: (response) => {
        this.loading.set(false);
        this.message.set(
          authResponseMessage(
            response,
            'If an account exists for this email, password reset instructions will be sent.',
          ),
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
                apiErrorMessage(error, 'The request could not be completed. Please try again.'),
              ),
        );
      },
    });
  }
}
