import type { SQLiteValue } from "react-native-nitro-sqlite";
import { getDatabase } from "./database";
import { getLocalDayId, getLocalHour } from "./dates";
import { assertNoJobRunning } from "./jobLock";

export type DaySummary = {
  id: string;
  createdAt: number;
  recordingCount: number;
  totalDurationMs: number;
};

export type Recording = {
  id: string;
  dayId: string;
  startedAt: number;
  hour: number;
  durationMs: number;
  comment: string;
  fileName: string;
  isMuted: boolean;
  createdAt: number;
  updatedAt: number;
};

export type NewRecordingInput = {
  startedAt: number;
  durationMs: number;
  comment?: string;
  fileName: string;
  isMuted?: boolean;
};

type QueryRow = Record<string, SQLiteValue>;

const RECORDING_COLUMNS =
  "id, day_id, started_at, hour, duration_ms, comment, file_name, is_muted, created_at, updated_at";

let recordingSequence = 0;

function createRecordingId(startedAt: number): string {
  recordingSequence += 1;

  const random = Math.random().toString(36).slice(2, 10);

  return `rec_${startedAt.toString(36)}_${recordingSequence.toString(36)}_${random}`;
}

function normalizeStartedAt(startedAt: number): number {
  if (!Number.isFinite(startedAt) || startedAt < 0) {
    throw new Error("startedAt must be a non-negative epoch in milliseconds.");
  }

  return startedAt;
}

function normalizeDuration(durationMs: number): number {
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    throw new Error("durationMs must be a non-negative number.");
  }

  return durationMs;
}

function normalizeFileName(fileName: string): string {
  if (fileName.length === 0) {
    throw new Error("fileName must not be empty.");
  }

  if (fileName.startsWith("/")) {
    throw new Error("fileName must be relative to the document directory.");
  }

  if (fileName.split("/").includes("..")) {
    throw new Error("fileName must stay inside the document directory.");
  }

  return fileName;
}

function readString(row: QueryRow, column: string): string {
  const value = row[column];

  if (typeof value !== "string") {
    throw new Error(`Unexpected value in column ${column}.`);
  }

  return value;
}

function readNumber(row: QueryRow, column: string): number {
  const value = row[column];

  if (typeof value !== "number") {
    throw new Error(`Unexpected value in column ${column}.`);
  }

  return value;
}

function mapDaySummaryRow(row: QueryRow): DaySummary {
  return {
    id: readString(row, "id"),
    createdAt: readNumber(row, "created_at"),
    recordingCount: readNumber(row, "recording_count"),
    totalDurationMs: readNumber(row, "total_duration_ms"),
  };
}

function mapRecordingRow(row: QueryRow): Recording {
  return {
    id: readString(row, "id"),
    dayId: readString(row, "day_id"),
    startedAt: readNumber(row, "started_at"),
    hour: readNumber(row, "hour"),
    durationMs: readNumber(row, "duration_ms"),
    comment: readString(row, "comment"),
    fileName: readString(row, "file_name"),
    isMuted: readNumber(row, "is_muted") === 1,
    createdAt: readNumber(row, "created_at"),
    updatedAt: readNumber(row, "updated_at"),
  };
}

export async function listDays(): Promise<DaySummary[]> {
  const connection = await getDatabase();
  const rows = await connection.executeAsync(
    `SELECT days.id AS id,
            days.created_at AS created_at,
            COUNT(recordings.id) AS recording_count,
            COALESCE(SUM(recordings.duration_ms), 0) AS total_duration_ms
       FROM days
       LEFT JOIN recordings ON recordings.day_id = days.id
      GROUP BY days.id
      ORDER BY days.id DESC`,
  );

  return rows.results.map(mapDaySummaryRow);
}

export async function ensureDay(dayId: string): Promise<void> {
  const connection = await getDatabase();

  await connection.executeAsync(
    "INSERT OR IGNORE INTO days (id, created_at) VALUES (?, ?)",
    [dayId, Date.now()],
  );
}

export async function listRecordings(dayId: string): Promise<Recording[]> {
  const connection = await getDatabase();
  const rows = await connection.executeAsync(
    `SELECT ${RECORDING_COLUMNS}
       FROM recordings
      WHERE day_id = ?
      ORDER BY started_at, id`,
    [dayId],
  );

  return rows.results.map(mapRecordingRow);
}

export async function addRecording(input: NewRecordingInput): Promise<Recording> {
  const connection = await getDatabase();
  const startedAt = normalizeStartedAt(input.startedAt);
  const durationMs = normalizeDuration(input.durationMs);
  const fileName = normalizeFileName(input.fileName);
  const comment = input.comment ?? "";
  const isMuted = input.isMuted === true;
  const dayId = getLocalDayId(startedAt);
  const hour = getLocalHour(startedAt);
  const now = Date.now();
  const id = createRecordingId(startedAt);

  await connection.transaction(async (transaction) => {
    await transaction.executeAsync(
      "INSERT INTO days (id, created_at) VALUES (?, ?) ON CONFLICT (id) DO NOTHING",
      [dayId, now],
    );
    await transaction.executeAsync(
      `INSERT INTO recordings (${RECORDING_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, dayId, startedAt, hour, durationMs, comment, fileName, isMuted ? 1 : 0, now, now],
    );
  });

  return {
    id,
    dayId,
    startedAt,
    hour,
    durationMs,
    comment,
    fileName,
    isMuted,
    createdAt: now,
    updatedAt: now,
  };
}

export async function deleteRecording(
  dayId: string,
  recordingId: string,
): Promise<string | null> {
  assertNoJobRunning();

  const connection = await getDatabase();

  return connection.transaction(async (transaction) => {
    const rows = await transaction.executeAsync(
      "SELECT file_name FROM recordings WHERE id = ? AND day_id = ?",
      [recordingId, dayId],
    );
    const row: QueryRow | undefined = rows.results[0];

    const fileName = row === undefined ? null : readString(row, "file_name");

    await transaction.executeAsync("DELETE FROM recordings WHERE id = ? AND day_id = ?", [
      recordingId,
      dayId,
    ]);

    return fileName;
  });
}

export async function updateRecordingComment(
  dayId: string,
  recordingId: string,
  comment: string,
): Promise<void> {
  const connection = await getDatabase();

  await connection.executeAsync(
    "UPDATE recordings SET comment = ?, updated_at = ? WHERE id = ? AND day_id = ?",
    [comment, Date.now(), recordingId, dayId],
  );
}

export async function updateRecordingMuted(
  dayId: string,
  recordingId: string,
  isMuted: boolean,
): Promise<void> {
  const connection = await getDatabase();

  await connection.executeAsync(
    "UPDATE recordings SET is_muted = ?, updated_at = ? WHERE id = ? AND day_id = ?",
    [isMuted ? 1 : 0, Date.now(), recordingId, dayId],
  );
}

export async function deleteDay(dayId: string): Promise<string[]> {
  assertNoJobRunning();

  const connection = await getDatabase();

  return connection.transaction(async (transaction) => {
    const rows = await transaction.executeAsync(
      "SELECT file_name FROM recordings WHERE day_id = ? ORDER BY started_at, id",
      [dayId],
    );

    await transaction.executeAsync("DELETE FROM days WHERE id = ?", [dayId]);

    return rows.results.map((row) => readString(row, "file_name"));
  });
}
