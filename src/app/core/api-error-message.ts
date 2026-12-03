import { HttpErrorResponse } from '@angular/common/http';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function responseBody(error: unknown): Record<string, unknown> | null {
  const body =
    error instanceof HttpErrorResponse
      ? error.error
      : typeof error === 'object' && error !== null && 'error' in error
        ? error.error
        : null;
  return isRecord(body) ? body : null;
}

function responseStatus(error: unknown): number | undefined {
  const status =
    error instanceof HttpErrorResponse
      ? error.status
      : typeof error === 'object' && error !== null && 'status' in error
        ? error.status
        : undefined;
  return typeof status === 'number' ? status : undefined;
}

function responseDetail(error: unknown): string | null {
  const detail = responseBody(error)?.['detail'];
  return typeof detail === 'string' && detail.trim() ? detail : null;
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  const status = responseStatus(error);

  if (status === 400) {
    return responseDetail(error) ?? 'Please check the submitted information and try again.';
  }
  if (status === 403) {
    return 'You do not have permission to perform this action.';
  }
  if (status === 404) {
    return 'The requested record could not be found.';
  }
  if (status === 401) {
    return 'Your session has expired. Sign in again to continue.';
  }
  if (status === 409) {
    return 'This request conflicts with existing data or a duplicate record.';
  }
  if (status === 500) {
    return 'An unexpected server error occurred. Please try again later.';
  }
  if (status === 0 || status === 502 || status === 503 || status === 504) {
    return 'The backend is unavailable. Please check your connection and try again.';
  }
  return fallback;
}
