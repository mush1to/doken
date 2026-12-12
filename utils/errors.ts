export function readErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.name.length > 0 ? `${error.name} ${error.message}` : error.message;
  }

  if (typeof error === 'string') {
    return error;
  }

  return '';
}

export function isNotLinkedError(error: unknown): boolean {
  return readErrorMessage(error).includes('not linked');
}

export function isBusyErrorMessage(error: unknown): boolean {
  return readErrorMessage(error).includes('busy');
}
