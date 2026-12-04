import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { AuthService } from '../../core/auth.service';
import {
  authApiMessage,
  authErrorMessage,
  authResponseMessage,
} from '../../core/auth-error-message';
import { apiFieldError, applyApiValidationErrors } from '../../core/api-validation';
import { TranslatePipe } from '../../core/translate.pipe';

@Component({
  selector: 'app-login',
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
      <hlm-card class="login-card" aria-labelledby="login-title">
        <hlm-card-header class="card-header">
          <div class="header-main">
            <a class="brand" routerLink="/" [attr.aria-label]="'POS System home' | t">
              <span class="brand-mark" aria-hidden="true">P</span>
              <span>POS System</span>
            </a>
            <div class="card-heading">
              <h1 hlmCardTitle id="login-title">{{ 'Login to your account' | t }}</h1>
              <p hlmCardDescription>{{ 'Enter your email below to login to your account.' | t }}</p>
            </div>
          </div>
          <div hlmCardAction>
            <a hlmBtn variant="link" routerLink="/signup">{{ 'Sign Up' | t }}</a>
          </div>
        </hlm-card-header>

        <div hlmCardContent>
          <form id="login-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="fields">
              <div class="field">
                <label hlmLabel for="login-email">{{ 'Email' | t }}</label>
                <input
                  id="login-email"
                  type="email"
                  hlmInput
                  formControlName="email"
                  autocomplete="email"
                  [placeholder]="'name@example.com' | t"
                  required
                  [attr.aria-invalid]="hasError('email')"
                  [attr.aria-describedby]="hasError('email') ? 'login-email-error' : null"
                />
                @if (hasError('email')) {
                  <span id="login-email-error" class="form-error">{{ fieldError('email') }}</span>
                }
              </div>

              <a class="text-link" routerLink="/forgot-password">{{ 'Forgot password?' | t }}</a>

              <div class="field">
                <label hlmLabel for="login-password">{{ 'Password' | t }}</label>
                <input
                  id="login-password"
                  type="password"
                  hlmInput
                  formControlName="password"
                  autocomplete="current-password"
                  [placeholder]="'Enter your password' | t"
                  required
                  [attr.aria-invalid]="hasError('password')"
                  [attr.aria-describedby]="hasError('password') ? 'login-password-error' : null"
                />
                @if (hasError('password')) {
                  <span id="login-password-error" class="form-error">{{
                    fieldError('password')
                  }}</span>
                }
              </div>
            </div>

            @if (error()) {
              <p class="form-error" role="alert">{{ error() | t }}</p>
            }
            @if (canResendConfirmation()) {
              <div class="resend">
                <button
                  hlmBtn
                  type="button"
                  variant="link"
                  [disabled]="resending()"
                  (click)="resendConfirmation()"
                >
                  {{ (resending() ? 'Sending…' : 'Resend confirmation email') | t }}
                </button>
                @if (resendMessage()) {
                  <p role="status">{{ resendMessage() | t }}</p>
                }
              </div>
            }
          </form>
        </div>

        <hlm-card-footer class="card-footer">
          <button
            hlmBtn
            type="submit"
            class="submit-button"
            form="login-form"
            [disabled]="loading()"
          >
            {{ (loading() ? 'Signing in…' : 'Login') | t }}
          </button>
        </hlm-card-footer>
      </hlm-card>
    </main>
  `,
  styles: `
    .auth-page {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      background:
        radial-gradient(ellipse at 12% 8%, oklch(0.94 0.04 255 / 60%), transparent 35%),
        var(--background);
    }

    .login-card {
      width: min(100%, 448px);
      box-shadow: 0 24px 70px oklch(0.2 0.03 260 / 10%);
    }

    .card-header {
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 16px;
    }

    .header-main {
      display: grid;
      gap: 24px;
    }

    .card-heading h1 {
      margin: 0;
      font-size: 1.25rem;
    }

    .brand {
      display: inline-flex;
      width: fit-content;
      align-items: center;
      gap: 10px;
      color: inherit;
      font-weight: 700;
      text-decoration: none;
    }

    .brand-mark {
      display: grid;
      width: 36px;
      height: 36px;
      place-items: center;
      border-radius: 11px;
      background: var(--primary);
      color: var(--primary-foreground);
    }

    .card-heading p {
      margin: 6px 0 0;
    }

    .fields {
      display: flex;
      flex-direction: column;
      gap: 24px;
    }

    .field {
      display: grid;
      gap: 8px;
    }

    .submit-button {
      width: 100%;
    }

    .card-footer {
      flex-direction: column;
      gap: 8px;
    }

    .form-error {
      margin: 16px 0 0;
      color: var(--destructive);
      font-size: 0.875rem;
    }

    .text-link {
      width: fit-content;
      color: var(--foreground);
      font-size: 0.875rem;
      text-underline-offset: 4px;
    }

    .resend {
      display: grid;
      justify-items: start;
      margin-top: 12px;
    }

    .resend p {
      margin: 0;
      font-size: 0.875rem;
    }

    @media (max-width: 480px) {
      .login-card {
        width: 100%;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly error = signal('');
  readonly canResendConfirmation = signal(false);
  readonly resending = signal(false);
  readonly resendMessage = signal('');
  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  hasError(controlName: 'email' | 'password'): boolean {
    return !!this.fieldError(controlName);
  }

  fieldError(controlName: 'email' | 'password'): string | null {
    const control = this.form.controls[controlName];
    return apiFieldError(control, control.touched);
  }

  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, password } = this.form.getRawValue();
    this.loading.set(true);
    this.error.set('');
    this.canResendConfirmation.set(false);
    this.resendMessage.set('');
    this.auth.login(email, password).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigate([this.auth.homeRoute()]);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        const status =
          typeof err === 'object' &&
          err !== null &&
          'status' in err &&
          typeof err.status === 'number'
            ? err.status
            : 0;
        const validation = applyApiValidationErrors(this.form, err);
        if (validation.handled) {
          this.error.set(validation.message);
        } else if (status === 403) {
          this.error.set(
            authApiMessage(
              err,
              'Sign-in was denied. Your email may not be confirmed, or your account may be unavailable.',
            ),
          );
          this.canResendConfirmation.set(true);
        } else {
          this.error.set(authApiMessage(err, authErrorMessage(status)));
        }
      },
    });
  }

  resendConfirmation() {
    const email = this.form.controls.email.value.trim();
    if (!email || this.form.controls.email.invalid) {
      this.form.controls.email.markAsTouched();
      this.resendMessage.set('Enter a valid email address first.');
      return;
    }
    this.resending.set(true);
    this.resendMessage.set('');
    this.auth.resendConfirmation(email).subscribe({
      next: (response) => {
        this.resending.set(false);
        this.resendMessage.set(
          authResponseMessage(
            response,
            'If an account exists for this email, a confirmation message will be sent.',
          ),
        );
      },
      error: (error: unknown) => {
        this.resending.set(false);
        this.resendMessage.set(
          authApiMessage(
            error,
            'The confirmation request could not be completed. Please try again.',
          ),
        );
      },
    });
  }
}
