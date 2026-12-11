export const COMMENT_MAX_LENGTH = 200;

export function normalizeComment(value: string): string {
  return value.trim().slice(0, COMMENT_MAX_LENGTH);
}
