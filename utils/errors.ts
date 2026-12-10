export function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '';
}

export function isNotLinkedError(error: unknown): boolean {
  return readErrorMessage(error).includes('not linked');
}

export function isBusyErrorMessage(error: unknown): boolean {
  return readErrorMessage(error).includes('busy');
}
