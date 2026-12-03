export function authErrorMessage(status: number): string {
  if (status === 0 || status === 502 || status === 503 || status === 504) {
    return 'The backend is unavailable at localhost:8080. Please make sure it is running.';
  }
  if (status === 401) return 'The email or password is incorrect.';
  if (status === 403) {
    return 'Access was denied. Check your account status or contact an administrator.';
  }
  if (status === 409) {
    return 'An account or store with these details already exists.';
  }
  if (status === 404) return 'The requested record could not be found.';
  if (status === 500) return 'An unexpected server error occurred. Please try again later.';
  if (status === 400) return 'Please check the submitted information and try again.';
  return `The request failed (HTTP ${status}). Please try again.`;
}

export function authApiMessage(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null && 'status' in error && error.status === 500) {
    return fallback;
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'error' in error &&
    typeof error.error === 'string' &&
    error.error.trim()
  ) {
    return error.error;
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'error' in error &&
    typeof error.error === 'object' &&
    error.error !== null &&
    'detail' in error.error &&
    typeof error.error.detail === 'string' &&
    error.error.detail.trim()
  ) {
    return error.error.detail;
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'error' in error &&
    typeof error.error === 'object' &&
    error.error !== null &&
    'message' in error.error &&
    typeof error.error.message === 'string' &&
    error.error.message.trim()
  ) {
    return error.error.message;
  }
  return fallback;
}

export function authResponseMessage(response: unknown, fallback: string): string {
  if (typeof response === 'string' && response.trim()) return response;
  if (
    typeof response === 'object' &&
    response !== null &&
    'message' in response &&
    typeof response.message === 'string' &&
    response.message.trim()
  ) {
    return response.message;
  }
  return fallback;
}
