import type { SQLiteValue } from "react-native-nitro-sqlite";

export const RECORDING_COLUMNS =
  "id, day_id, started_at, hour, duration_ms, comment, file_name, is_muted, created_at, updated_at";

export type QueryRow = Record<string, SQLiteValue>;

export function readString(row: QueryRow | undefined, column: string): string {
  const value = row?.[column];

  if (typeof value !== "string") {
    throw new Error(`Unexpected value in column ${column}.`);
  }

  return value;
}

export function readNumber(row: QueryRow | undefined, column: string): number {
  const value = row?.[column];

  if (typeof value !== "number") {
    throw new Error(`Unexpected value in column ${column}.`);
  }

  return value;
}
