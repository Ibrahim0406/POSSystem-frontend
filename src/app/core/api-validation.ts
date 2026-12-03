import { AbstractControl, ValidationErrors } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validationBody(error: unknown): Record<string, unknown> | null {
  const body = error instanceof HttpErrorResponse ? error.error : null;
  return isRecord(body) ? body : null;
}

function validationMessage(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value;
  if (Array.isArray(value)) {
    const messages = value.filter(
      (message): message is string => typeof message === 'string' && !!message.trim(),
    );
    return messages.length ? messages.join(', ') : null;
  }
  return null;
}

export function notBlankValidator(control: AbstractControl): ValidationErrors | null {
  return typeof control.value === 'string' && !control.value.trim() ? { required: true } : null;
}

export interface ApiValidationResult {
  handled: boolean;
  message: string;
}

export function apiValidationErrors(error: unknown): Record<string, string> | null {
  if (!(error instanceof HttpErrorResponse) || error.status !== 400) return null;

  const errors = validationBody(error)?.['errors'];
  if (typeof errors !== 'object' || errors === null || Array.isArray(errors)) return null;

  return Object.fromEntries(
    Object.entries(errors)
      .map(([field, value]) => [field, validationMessage(value)] as const)
      .filter((entry): entry is readonly [string, string] => entry[1] !== null),
  );
}

export function applyApiValidationErrors(
  form: AbstractControl,
  error: unknown,
): ApiValidationResult {
  if (!(error instanceof HttpErrorResponse) || error.status !== 400) {
    return { handled: false, message: '' };
  }

  const body = validationBody(error);
  const errors = body?.['errors'];
  if (typeof errors !== 'object' || errors === null || Array.isArray(errors)) {
    const detail = body?.['detail'];
    return {
      handled: true,
      message:
        typeof detail === 'string' && detail.trim()
          ? detail
          : 'Please check the submitted information and try again.',
    };
  }

  const messages = apiValidationErrors(error) ?? {};
  let matched = 0;
  let unmatched = false;
  for (const [field, message] of Object.entries(messages)) {
    const control = form.get(field);
    if (!control) {
      unmatched = true;
      continue;
    }

    control.setErrors({ ...control.errors, api: message });
    matched++;
  }

  if (matched && !unmatched) return { handled: true, message: '' };
  const detail = body?.['detail'];
  const unassociatedMessages = Object.values(messages).join(', ');
  return {
    handled: true,
    message:
      (typeof detail === 'string' && detail.trim() ? detail : unassociatedMessages) ||
      'Please check the submitted information and try again.',
  };
}

export function apiFieldError(control: AbstractControl | null, touched: boolean): string | null {
  if (!control?.invalid) return null;
  const apiMessage = control.getError('api');
  if (typeof apiMessage === 'string') return apiMessage;
  if (!touched) return null;
  if (control.hasError('required')) return 'This field is required.';
  if (control.hasError('email')) return 'Enter a valid email address.';
  if (control.hasError('minlength')) {
    const requiredLength = control.getError('minlength')?.requiredLength;
    return `Enter at least ${requiredLength} characters.`;
  }
  return 'Check this value.';
}
