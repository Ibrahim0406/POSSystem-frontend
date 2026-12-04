import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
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
  selector: 'app-confirm-email',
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
      <hlm-card class="auth-card" aria-labelledby="confirm-title">
        <hlm-card-header>
          <h1 hlmCardTitle id="confirm-title">{{ 'Confirm your email' | t }}</h1>
          @if (state() === 'loading') {
            <p hlmCardDescription role="status">{{ 'Confirming your email…' | t }}</p>
          } @else if (state() === 'success') {
            <p hlmCardDescription role="status">{{ message() }}</p>
            <a hlmBtn routerLink="/login">{{ 'Go to sign in' | t }}</a>
          } @else {
            <p class="form-error" role="alert">{{ message() | t }}</p>
          }
        </hlm-card-header>

        <div hlmCardContent>
          <form [formGroup]="form" (ngSubmit)="resend()" novalidate>
            <div class="field">
              <label hlmLabel for="confirmation-email">{{ 'Resend confirmation email' | t }}</label>
              <input
                id="confirmation-email"
                type="email"
                hlmInput
                formControlName="email"
                autocomplete="email"
                required
                [attr.aria-invalid]="hasEmailError()"
                [attr.aria-describedby]="hasEmailError() ? 'confirmation-email-error' : null"
              />
            </div>
            @if (hasEmailError()) {
              <p id="confirmation-email-error" class="form-error">{{ emailError() | t }}</p>
            }
            <button hlmBtn type="submit" [disabled]="resending()">
              {{ (resending() ? 'Sending…' : 'Resend email') | t }}
            </button>
            @if (resendMessage()) {
              <p role="status">{{ resendMessage() | t }}</p>
            }
            @if (resendError()) {
              <p class="form-error" role="alert">{{ resendError() | t }}</p>
            }
          </form>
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
export class ConfirmEmail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  readonly state = signal<'loading' | 'success' | 'error'>('loading');
  readonly message = signal('Confirming your email…');
  readonly resending = signal(false);
  readonly resendMessage = signal('');
  readonly resendError = signal('');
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

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (!token) {
      this.state.set('error');
      this.message.set('This confirmation link is missing its token. Request a new email below.');
      return;
    }

    this.auth.confirmEmail(token).subscribe({
      next: (response) => {
        this.state.set('success');
        this.message.set(
          authResponseMessage(response, 'Your email has been confirmed. You can now sign in.'),
        );
      },
      error: (error: unknown) => {
        this.state.set('error');
        this.message.set(
          authApiMessage(
            error,
            apiErrorMessage(
              error,
              'This confirmation link is invalid or has expired. Request a new email below.',
            ),
          ),
        );
      },
    });
  }

  resend(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.resending.set(true);
    this.resendMessage.set('');
    this.resendError.set('');
    this.auth.resendConfirmation(this.form.controls.email.value).subscribe({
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
        const validation = applyApiValidationErrors(this.form, error);
        this.resendError.set(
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
