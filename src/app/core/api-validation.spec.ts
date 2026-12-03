import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup } from '@angular/forms';
import { apiErrorMessage } from './api-error-message';
import { apiFieldError, applyApiValidationErrors, notBlankValidator } from './api-validation';

describe('API validation helpers', () => {
  it('maps backend field messages onto nested form controls', () => {
    const form = new FormGroup({
      ownerEmail: new FormControl('', { nonNullable: true }),
      contact: new FormGroup({
        email: new FormControl('', { nonNullable: true }),
      }),
    });
    const error = new HttpErrorResponse({
      status: 400,
      error: {
        title: 'Bad Request',
        detail: 'Request validation failed',
        status: 400,
        errors: {
          ownerEmail: 'must be a well-formed email address',
          'contact.email': 'must be a well-formed email address',
        },
      },
    });

    expect(applyApiValidationErrors(form, error)).toEqual({ handled: true, message: '' });
    expect(apiFieldError(form.get('ownerEmail'), false)).toBe(
      'must be a well-formed email address',
    );
    expect(apiFieldError(form.get('contact.email'), false)).toBe(
      'must be a well-formed email address',
    );
  });

  it('uses the backend detail for validation fields that cannot be associated with a control', () => {
    const form = new FormGroup({ storeBrand: new FormControl('', { nonNullable: true }) });
    const error = new HttpErrorResponse({
      status: 400,
      error: {
        detail: 'Request validation failed',
        errors: { unknownField: 'must not be blank' },
      },
    });

    expect(applyApiValidationErrors(form, error)).toEqual({
      handled: true,
      message: 'Request validation failed',
    });
  });

  it('rejects whitespace-only text without rejecting non-empty values', () => {
    const control = new FormControl('   ', { nonNullable: true, validators: notBlankValidator });
    expect(control.hasError('required')).toBe(true);

    control.setValue('Store name');
    expect(control.valid).toBe(true);
  });

  it('displays the backend detail for a fieldless HTTP 400 response', () => {
    expect(
      apiErrorMessage(
        new HttpErrorResponse({
          status: 400,
          error: { title: 'Bad Request', detail: 'Request validation failed', status: 400 },
        }),
        'Fallback',
      ),
    ).toBe('Request validation failed');
  });

  it.each([
    [401, 'Your session has expired. Sign in again to continue.'],
    [403, 'You do not have permission to perform this action.'],
    [404, 'The requested record could not be found.'],
    [409, 'This request conflicts with existing data or a duplicate record.'],
    [500, 'An unexpected server error occurred. Please try again later.'],
  ])('provides a user-facing message for HTTP %s', (status, message) => {
    expect(apiErrorMessage(new HttpErrorResponse({ status }), 'Fallback')).toBe(message);
  });
});
