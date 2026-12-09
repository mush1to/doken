import ReactNativeBlobUtil from "react-native-blob-util";
import type { NitroSQLiteConnection, SQLiteValue } from "react-native-nitro-sqlite";
import {
  RECORDINGS_DIR,
  RECORDINGS_DIR_NAME,
  documentFileExists,
  ensureDirectory,
  resolveDocumentPath,
} from "../storage/files";
import {
  RECORDING_CONTAINER_EXTENSIONS,
  getRecordingFileExtension,
  hasAllowedRecordingExtension,
  isSafeRecordingFileName,
} from "../storage/recordingFile";
import {
  inspectContainerDataReferencesFrom,
  type ChunkReader,
  type ContainerReferenceVerdict,
} from "./mp4Container";
import { getDatabase } from "./database";
import { runJob } from "./jobLock";

const { fs } = ReactNativeBlobUtil;

export const DOKEN_FORMAT_VERSION = 1;

const RECORDING_COLUMNS =
  "id, day_id, started_at, hour, duration_ms, comment, file_name, is_muted, created_at, updated_at";

const EXPORT_PREPARE_PROGRESS = 0.2;
const EXPORT_VIDEO_PROGRESS_SPAN = 0.7;
const IMPORT_PREPARE_PROGRESS = 0.1;
const IMPORT_MERGE_PROGRESS_SPAN = 0.8;
const IMPORT_MAX_VIDEO_BYTES = 256 * 1024 * 1024;
const IMPORT_MAX_ARCHIVE_BYTES = 2 * 1024 * 1024 * 1024;
const IMPORT_MAX_RECORDINGS = 50000;

type Row = Record<string, SQLiteValue>;

export type DokenProgressCallback = (progress: number) => void;

export type ExportDokenInput = {
  destinationPath: string;
  onProgress?: DokenProgressCallback;
};

export type ExportDokenResult = {
  recordingCount: number;
  videoBytes: number;
};

export type ImportDokenInput = {
  sourcePath: string;
  onProgress?: DokenProgressCallback;
};

export type ImportDokenResult = {
  importedDays: number;
  importedRecordings: number;
  skippedRecordings: number;
  restoredFiles: number;
};

export type DokenFileErrorReason =
  | "file-not-found"
  | "not-sqlite"
  | "missing-meta"
  | "invalid-meta"
  | "missing-tables"
  | "unsupported-format-version"
  | "unsupported-schema-version"
  | "broken-rows"
  | "broken-videos"
  | "invalid-file-name"
  | "unsupported-video-format"
  | "insufficient-storage"
  | "archive-too-large";

export class DokenFileError extends Error {
  readonly reason: DokenFileErrorReason;

  constructor(reason: DokenFileErrorReason, message: string) {
    super(message);
    this.name = "DokenFileError";
    this.reason = reason;
  }
}

export class DokenExportTargetExistsError extends Error {
  constructor(destinationPath: string) {
    super(`The export destination already exists: ${destinationPath}`);
    this.name = "DokenExportTargetExistsError";
  }
}

export class DokenMissingVideoError extends Error {
  readonly fileNames: readonly string[];

  constructor(fileNames: readonly string[]) {
    super(`Recording files are missing or invalid: ${fileNames.join(", ")}`);
    this.name = "DokenMissingVideoError";
    this.fileNames = fileNames;
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function createSuffix(): string {
  return Math.random().toString(36).slice(2, 10);
}

function assertAbsolutePath(path: string, description: string): void {
  if (!path.startsWith("/")) {
    throw new Error(`${description} must be an absolute path.`);
  }
}

function getParentPath(path: string): string {
  const separatorIndex = path.lastIndexOf("/");

  return separatorIndex <= 0 ? "/" : path.slice(0, separatorIndex);
}

function createExportTempPath(destinationPath: string): string {
  return `${destinationPath}.partial-${createSuffix()}`;
}

function createImportTempPath(): string {
  return `${fs.dirs.CacheDir}/doken-import-${createSuffix()}.db`;
}

function createAttachAlias(prefix: string): string {
  return `${prefix}_${createSuffix()}`;
}

function readString(row: Row | undefined, column: string): string {
  const value = row?.[column];

  if (typeof value !== "string") {
    throw new Error(`Unexpected value in column ${column}.`);
  }

  return value;
}

function readNumber(row: Row | undefined, column: string): number {
  const value = row?.[column];

  if (typeof value !== "number") {
    throw new Error(`Unexpected value in column ${column}.`);
  }

  return value;
}

function toArrayBuffer(value: SQLiteValue | undefined): ArrayBuffer | null {
  if (value instanceof ArrayBuffer) {
    return value;
  }

  if (ArrayBuffer.isView(value)) {
    const view = value as ArrayBufferView;
    const copy = new Uint8Array(view.byteLength);

    copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));

    return copy.buffer as ArrayBuffer;
  }

  return null;
}

function toArrayBufferFromBytes(bytes: Uint8Array): ArrayBuffer {
  if (bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
    return bytes.buffer as ArrayBuffer;
  }

  const copy = new Uint8Array(bytes.byteLength);

  copy.set(bytes);

  return copy.buffer as ArrayBuffer;
}

function reportProgress(
  callback: DokenProgressCallback | undefined,
  progress: number,
): void {
  if (callback !== undefined) {
    callback(progress);
  }
}

function createRestoredFileName(fileName: string, startedAt: number): string {
  const timestamp = Number.isFinite(startedAt) ? Math.trunc(startedAt) : Date.now();

  return `${RECORDINGS_DIR_NAME}/${timestamp}-${createSuffix()}.${getRecordingFileExtension(fileName)}`;
}

async function chooseRestoredFileName(
  fileName: string,
  startedAt: number,
  reservedFileNames: Set<string>,
): Promise<string> {
  if (
    !reservedFileNames.has(fileName) &&
    !(await documentFileExists(resolveDocumentPath(fileName)))
  ) {
    reservedFileNames.add(fileName);

    return fileName;
  }

  for (;;) {
    const candidate = createRestoredFileName(fileName, startedAt);

    if (
      !reservedFileNames.has(candidate) &&
      !(await documentFileExists(resolveDocumentPath(candidate)))
    ) {
      reservedFileNames.add(candidate);

      return candidate;
    }
  }
}

async function readSchemaVersion(
  connection: NitroSQLiteConnection,
): Promise<number> {
  const result = await connection.executeAsync("PRAGMA user_version");

  return readNumber(result.results[0], "user_version");
}

async function removeFileIfPresent(path: string): Promise<void> {
  if (await fs.exists(path)) {
    await fs.unlink(path);
  }
}

async function detachQuietly(
  connection: NitroSQLiteConnection,
  alias: string,
  failures: string[],
): Promise<void> {
  try {
    await connection.executeAsync(`DETACH DATABASE ${alias}`);
  } catch (error) {
    failures.push(`detach ${alias}: ${describeError(error)}`);
  }
}

async function removeFileQuietly(path: string, failures: string[]): Promise<void> {
  try {
    await removeFileIfPresent(path);
  } catch (error) {
    failures.push(`${path}: ${describeError(error)}`);
  }
}

function failAfterCleanup(error: unknown, failures: string[]): never {
  if (failures.length === 0) {
    throw error;
  }

  throw new Error(`${describeError(error)} Cleanup also failed: ${failures.join("; ")}`, {
    cause: error,
  });
}

async function readArchiveMeta(
  connection: NitroSQLiteConnection,
  alias: string,
): Promise<{ formatVersion: number; schemaVersion: number }> {
  try {
    const result = await connection.executeAsync(
      `SELECT format_version, schema_version, exported_at FROM ${alias}.meta`,
    );

    if (result.results.length !== 1) {
      throw new DokenFileError(
        "invalid-meta",
        "The .doken file must have exactly one meta row.",
      );
    }

    const row = result.results[0];

    readNumber(row, "exported_at");

    return {
      formatVersion: readNumber(row, "format_version"),
      schemaVersion: readNumber(row, "schema_version"),
    };
  } catch (error) {
    if (error instanceof DokenFileError) {
      throw error;
    }

    throw new DokenFileError(
      "invalid-meta",
      `The .doken meta table could not be read: ${describeError(error)}`,
    );
  }
}

async function assertArchiveVideoTypes(
  connection: NitroSQLiteConnection,
  alias: string,
): Promise<void> {
  const typeResult = await connection.executeAsync(
    `SELECT COUNT(*) AS count FROM ${alias}.videos WHERE typeof(data) <> 'blob'`,
  );

  if (readNumber(typeResult.results[0], "count") > 0) {
    throw new DokenFileError(
      "broken-videos",
      "The .doken file has video data that is not a BLOB.",
    );
  }
}

const CONTAINER_HEADER_BYTES = 32;

function toUint8Array(value: SQLiteValue | undefined): Uint8Array | null {
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }

  if (ArrayBuffer.isView(value)) {
    const view = value as ArrayBufferView;

    return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  }

  return null;
}

async function readArchiveVideoChunk(
  connection: NitroSQLiteConnection,
  alias: string,
  recordingId: string,
  offset: number,
  length: number,
): Promise<Uint8Array | null> {
  const result = await connection.executeAsync(
    `SELECT substr(data, ?, ?) AS chunk, length(data) AS total
       FROM ${alias}.videos WHERE recording_id = ?`,
    [offset + 1, length, recordingId],
  );
  const row = result.results[0];

  if (row === undefined) {
    return null;
  }

  return toUint8Array(row.chunk);
}

function describeContainerVerdict(verdict: ContainerReferenceVerdict): string {
  return verdict === "external-reference"
    ? "a data reference outside the recording"
    : "a container whose data references could not be read";
}

async function assertArchiveContainerReferences(
  connection: NitroSQLiteConnection,
  alias: string,
): Promise<void> {
  const countResult = await connection.executeAsync(
    `SELECT COUNT(*) AS count FROM ${alias}.recordings`,
  );
  const recordingCount = readNumber(countResult.results[0], "count");

  if (recordingCount > IMPORT_MAX_RECORDINGS) {
    throw new DokenFileError(
      "unsupported-video-format",
      `The .doken file has more recordings than the import limit (${recordingCount} > ${IMPORT_MAX_RECORDINGS}).`,
    );
  }

  const rows = await connection.executeAsync(
    `SELECT recordings.id AS id, recordings.file_name AS file_name, length(videos.data) AS size
       FROM ${alias}.recordings AS recordings
       JOIN ${alias}.videos AS videos ON videos.recording_id = recordings.id
       ORDER BY recordings.started_at, recordings.id`,
  );

  for (const row of rows.results) {
    const recordingId = readString(row, "id");
    const fileName = readString(row, "file_name");
    const size = readNumber(row, "size");

    if (size < CONTAINER_HEADER_BYTES) {
      throw new DokenFileError(
        "unsupported-video-format",
        `The .doken file has a recording too small to inspect: ${fileName}`,
      );
    }

    const read: ChunkReader = (offset, length) =>
      readArchiveVideoChunk(connection, alias, recordingId, offset, length);
    const verdict = await inspectContainerDataReferencesFrom(read, size);

    if (verdict !== "self-contained") {
      throw new DokenFileError(
        "unsupported-video-format",
        `The .doken file has a recording with ${describeContainerVerdict(verdict)}: ${fileName}`,
      );
    }
  }
}

async function assertArchiveVideoSize(
  connection: NitroSQLiteConnection,
  alias: string,
): Promise<void> {
  const sizeResult = await connection.executeAsync(
    `SELECT COALESCE(MAX(length(data)), 0) AS max_bytes,
            COALESCE(SUM(length(data)), 0) AS total_bytes
       FROM ${alias}.videos`,
  );
  const maxBytes = readNumber(sizeResult.results[0], "max_bytes");
  const totalBytes = readNumber(sizeResult.results[0], "total_bytes");

  if (maxBytes > IMPORT_MAX_VIDEO_BYTES || totalBytes > IMPORT_MAX_ARCHIVE_BYTES) {
    throw new DokenFileError(
      "archive-too-large",
      `The .doken file has more video data than the import limit: the largest video is ${maxBytes} bytes and the total is ${totalBytes} bytes (limit ${IMPORT_MAX_VIDEO_BYTES} bytes per video and ${IMPORT_MAX_ARCHIVE_BYTES} bytes in total).`,
    );
  }
}

async function validateArchiveStructure(
  connection: NitroSQLiteConnection,
  alias: string,
): Promise<void> {
  const tableResult = await connection.executeAsync(
    `SELECT name FROM ${alias}.sqlite_master WHERE type = 'table'`,
  );
  const tableNames = new Set(
    tableResult.results.map((row) => readString(row, "name")),
  );

  if (!tableNames.has("meta")) {
    throw new DokenFileError(
      "missing-meta",
      "The .doken file does not have a meta table.",
    );
  }

  if (
    !tableNames.has("days") ||
    !tableNames.has("recordings") ||
    !tableNames.has("videos")
  ) {
    throw new DokenFileError(
      "missing-tables",
      "The .doken file does not have the required tables.",
    );
  }

  const meta = await readArchiveMeta(connection, alias);

  if (meta.formatVersion !== DOKEN_FORMAT_VERSION) {
    throw new DokenFileError(
      "unsupported-format-version",
      `The .doken format version ${meta.formatVersion} is not supported (expected ${DOKEN_FORMAT_VERSION}).`,
    );
  }

  const currentSchemaVersion = await readSchemaVersion(connection);

  if (meta.schemaVersion !== currentSchemaVersion) {
    throw new DokenFileError(
      "unsupported-schema-version",
      `The .doken schema version ${meta.schemaVersion} does not match the app schema version ${currentSchemaVersion}.`,
    );
  }

  const archiveVersionResult = await connection.executeAsync(
    `PRAGMA ${alias}.user_version`,
  );
  const archiveUserVersion = readNumber(
    archiveVersionResult.results[0],
    "user_version",
  );

  if (archiveUserVersion !== meta.schemaVersion) {
    throw new DokenFileError(
      "unsupported-schema-version",
      `The .doken file records schema version ${meta.schemaVersion} but its user_version is ${archiveUserVersion}.`,
    );
  }

  const dayRowResult = await connection.executeAsync(
    `SELECT COUNT(*) AS count
       FROM ${alias}.days
      WHERE id IS NULL OR created_at IS NULL`,
  );

  if (readNumber(dayRowResult.results[0], "count") > 0) {
    throw new DokenFileError(
      "broken-rows",
      "The .doken file has incomplete day rows.",
    );
  }

  const recordingRowResult = await connection.executeAsync(
    `SELECT COUNT(*) AS count
       FROM ${alias}.recordings
      WHERE id IS NULL
         OR day_id IS NULL
         OR started_at IS NULL
         OR hour IS NULL
         OR hour NOT BETWEEN 0 AND 23
         OR duration_ms IS NULL
         OR duration_ms < 0
         OR comment IS NULL
         OR file_name IS NULL
         OR is_muted IS NULL
         OR is_muted NOT IN (0, 1)
         OR created_at IS NULL
         OR updated_at IS NULL`,
  );

  if (readNumber(recordingRowResult.results[0], "count") > 0) {
    throw new DokenFileError(
      "broken-rows",
      "The .doken file has incomplete recording rows.",
    );
  }

  const orphanResult = await connection.executeAsync(
    `SELECT COUNT(*) AS count
       FROM ${alias}.recordings AS recordings
       LEFT JOIN ${alias}.days AS days ON days.id = recordings.day_id
      WHERE days.id IS NULL`,
  );

  if (readNumber(orphanResult.results[0], "count") > 0) {
    throw new DokenFileError(
      "broken-rows",
      "The .doken file has recordings without a matching day.",
    );
  }

  await assertArchiveVideoTypes(connection, alias);

  const videoResult = await connection.executeAsync(
    `SELECT
       (SELECT COUNT(*)
          FROM ${alias}.recordings AS recordings
          LEFT JOIN ${alias}.videos AS videos ON videos.recording_id = recordings.id
         WHERE videos.recording_id IS NULL
            OR COALESCE(videos.byte_length, -1) <> COALESCE(length(videos.data), -1)) AS broken_count,
       (SELECT COUNT(*) - COUNT(DISTINCT recording_id) FROM ${alias}.videos) AS duplicate_count`,
  );
  const brokenCount = readNumber(videoResult.results[0], "broken_count");
  const duplicateCount = readNumber(videoResult.results[0], "duplicate_count");

  if (brokenCount > 0 || duplicateCount > 0) {
    throw new DokenFileError(
      "broken-videos",
      "The .doken file has missing or inconsistent video data.",
    );
  }

  await assertArchiveVideoSize(connection, alias);

  const fileNameResult = await connection.executeAsync(
    `SELECT file_name FROM ${alias}.recordings`,
  );

  for (const row of fileNameResult.results) {
    const fileName = readString(row, "file_name");

    if (!isSafeRecordingFileName(fileName)) {
      throw new DokenFileError(
        "invalid-file-name",
        `The .doken file has an invalid recording file name: ${fileName}`,
      );
    }

    if (!hasAllowedRecordingExtension(fileName)) {
      throw new DokenFileError(
        "unsupported-video-format",
        `The .doken file has a recording in an unsupported format: ${fileName} (allowed: ${RECORDING_CONTAINER_EXTENSIONS.join(", ")})`,
      );
    }
  }

  await assertArchiveContainerReferences(connection, alias);
}

async function validateDokenArchive(
  connection: NitroSQLiteConnection,
  alias: string,
): Promise<void> {
  try {
    await validateArchiveStructure(connection, alias);
  } catch (error) {
    if (error instanceof DokenFileError) {
      throw error;
    }

    throw new DokenFileError(
      "broken-rows",
      `The .doken file could not be read: ${describeError(error)}`,
    );
  }
}

export async function exportDoken(
  input: ExportDokenInput,
): Promise<ExportDokenResult> {
  assertAbsolutePath(input.destinationPath, "The export destination");

  return runJob(async () => {
    reportProgress(input.onProgress, 0);

    if (await documentFileExists(input.destinationPath)) {
      throw new DokenExportTargetExistsError(input.destinationPath);
    }

    await ensureDirectory(getParentPath(input.destinationPath));

    const connection = await getDatabase();
    const tempPath = createExportTempPath(input.destinationPath);
    const alias = createAttachAlias("doken_export");
    let attached = false;

    try {
      await connection.executeAsync("VACUUM INTO ?1", [tempPath]);
      await connection.executeAsync(`ATTACH DATABASE ?1 AS ${alias}`, [tempPath]);
      attached = true;
      await connection.executeAsync(
        `CREATE TABLE ${alias}.meta (
          format_version INTEGER NOT NULL,
          schema_version INTEGER NOT NULL,
          exported_at INTEGER NOT NULL
        )`,
      );
      await connection.executeAsync(
        `CREATE TABLE ${alias}.videos (
          recording_id TEXT PRIMARY KEY NOT NULL,
          data BLOB NOT NULL,
          byte_length INTEGER NOT NULL
        )`,
      );

      const schemaVersion = await readSchemaVersion(connection);

      await connection.executeAsync(
        `INSERT INTO ${alias}.meta (format_version, schema_version, exported_at) VALUES (?, ?, ?)`,
        [DOKEN_FORMAT_VERSION, schemaVersion, Date.now()],
      );

      const recordingsResult = await connection.executeAsync(
        `SELECT id, file_name FROM ${alias}.recordings ORDER BY started_at, id`,
      );
      const recordings = recordingsResult.results.map((row) => ({
        id: readString(row, "id"),
        fileName: readString(row, "file_name"),
      }));
      const missingFileNames: string[] = [];

      for (const recording of recordings) {
        if (
          !isSafeRecordingFileName(recording.fileName) ||
          !(await documentFileExists(resolveDocumentPath(recording.fileName)))
        ) {
          missingFileNames.push(recording.fileName);
        }
      }

      if (missingFileNames.length > 0) {
        throw new DokenMissingVideoError(missingFileNames);
      }

      reportProgress(input.onProgress, EXPORT_PREPARE_PROGRESS);

      let videoBytes = 0;

      for (let index = 0; index < recordings.length; index += 1) {
        const recording = recordings[index];
        const bytes = await fs.readFile(
          resolveDocumentPath(recording.fileName),
          "bytes",
        );
        const data = toArrayBufferFromBytes(bytes);

        await connection.executeAsync(
          `INSERT INTO ${alias}.videos (recording_id, data, byte_length) VALUES (?, ?, ?)`,
          [recording.id, data, data.byteLength],
        );

        videoBytes += data.byteLength;

        reportProgress(
          input.onProgress,
          EXPORT_PREPARE_PROGRESS +
            (EXPORT_VIDEO_PROGRESS_SPAN * (index + 1)) / recordings.length,
        );
      }

      await connection.executeAsync(`DETACH DATABASE ${alias}`);
      attached = false;

      if (await documentFileExists(input.destinationPath)) {
        throw new DokenExportTargetExistsError(input.destinationPath);
      }

      await fs.mv(tempPath, input.destinationPath);

      reportProgress(input.onProgress, 1);

      return { recordingCount: recordings.length, videoBytes };
    } catch (error) {
      const cleanupFailures: string[] = [];

      if (attached) {
        await detachQuietly(connection, alias, cleanupFailures);
      }

      await removeFileQuietly(tempPath, cleanupFailures);

      failAfterCleanup(error, cleanupFailures);
    }
  });
}

async function readSourceFileSize(path: string): Promise<number> {
  try {
    const stat = await fs.stat(path);

    return stat.size;
  } catch (error) {
    throw new DokenFileError(
      "file-not-found",
      `The .doken file could not be read: ${describeError(error)}`,
    );
  }
}

async function assertImportStorageAvailable(sourceBytes: number): Promise<void> {
  let freeBytes: number;

  try {
    freeBytes = (await fs.df()).free;
  } catch (error) {
    throw new DokenFileError(
      "insufficient-storage",
      `The free space for the .doken copy could not be confirmed: ${describeError(error)}`,
    );
  }

  const requiredBytes = sourceBytes * 2;

  if (freeBytes < requiredBytes) {
    throw new DokenFileError(
      "insufficient-storage",
      `The .doken file needs ${requiredBytes} bytes of free space (twice its ${sourceBytes} bytes) but only ${freeBytes} bytes are free.`,
    );
  }
}

export async function importDoken(
  input: ImportDokenInput,
): Promise<ImportDokenResult> {
  assertAbsolutePath(input.sourcePath, "The import source");

  return runJob(async () => {
    reportProgress(input.onProgress, 0);

    if (!(await documentFileExists(input.sourcePath))) {
      throw new DokenFileError(
        "file-not-found",
        `The .doken file does not exist: ${input.sourcePath}`,
      );
    }

    const sourceBytes = await readSourceFileSize(input.sourcePath);

    await assertImportStorageAvailable(sourceBytes);

    const connection = await getDatabase();
    const tempPath = createImportTempPath();
    const alias = createAttachAlias("doken_import");
    const restoredFileNames: string[] = [];
    let attached = false;
    let merged = false;

    try {
      await fs.cp(input.sourcePath, tempPath);

      try {
        await connection.executeAsync(`ATTACH DATABASE ?1 AS ${alias}`, [tempPath]);
      } catch (error) {
        throw new DokenFileError(
          "not-sqlite",
          `The file is not a readable SQLite database: ${describeError(error)}`,
        );
      }

      attached = true;

      await validateDokenArchive(connection, alias);
      await ensureDirectory(RECORDINGS_DIR);

      reportProgress(input.onProgress, IMPORT_PREPARE_PROGRESS);

      const existingFileNames = await connection.executeAsync(
        "SELECT file_name FROM main.recordings",
      );
      const reservedFileNames = new Set(
        existingFileNames.results.map((row) => readString(row, "file_name")),
      );

      const result = await connection.transaction(async (transaction) => {
        const archiveCountResult = await transaction.executeAsync(
          `SELECT COUNT(*) AS count FROM ${alias}.recordings`,
        );
        const archiveCount = readNumber(archiveCountResult.results[0], "count");
        const recordingsResult = await transaction.executeAsync(
          `SELECT ${RECORDING_COLUMNS} FROM ${alias}.recordings AS archive
            WHERE NOT EXISTS (
              SELECT 1 FROM main.recordings AS existing WHERE existing.id = archive.id
            )
            ORDER BY archive.started_at, archive.id`,
        );
        const recordings = recordingsResult.results;
        const skippedRecordings = archiveCount - recordings.length;
        const dayIds = new Set(recordings.map((row) => readString(row, "day_id")));
        let importedDays = 0;
        let importedRecordings = 0;
        let restoredFiles = 0;

        for (const dayId of dayIds) {
          const dayResult = await transaction.executeAsync(
            `INSERT OR IGNORE INTO main.days (id, created_at)
             SELECT id, created_at FROM ${alias}.days WHERE id = ?`,
            [dayId],
          );

          importedDays += dayResult.rowsAffected;
        }

        for (let index = 0; index < recordings.length; index += 1) {
          const row = recordings[index];
          const id = readString(row, "id");
          const startedAt = readNumber(row, "started_at");
          const fileName = await chooseRestoredFileName(
            readString(row, "file_name"),
            startedAt,
            reservedFileNames,
          );
          await transaction.executeAsync(
            `INSERT INTO main.recordings (${RECORDING_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              readString(row, "day_id"),
              startedAt,
              readNumber(row, "hour"),
              readNumber(row, "duration_ms"),
              readString(row, "comment"),
              fileName,
              readNumber(row, "is_muted"),
              readNumber(row, "created_at"),
              readNumber(row, "updated_at"),
            ],
          );

          const videoResult = await transaction.executeAsync(
            `SELECT data FROM ${alias}.videos WHERE recording_id = ?`,
            [id],
          );
          const data = toArrayBuffer(videoResult.results[0]?.data);

          if (data === null) {
            throw new DokenFileError(
              "broken-videos",
              `The .doken file has no video data for recording ${id}.`,
            );
          }

          restoredFileNames.push(fileName);
          await fs.writeFile(resolveDocumentPath(fileName), data);

          importedRecordings += 1;
          restoredFiles += 1;

          reportProgress(
            input.onProgress,
            IMPORT_PREPARE_PROGRESS +
              (IMPORT_MERGE_PROGRESS_SPAN * (index + 1)) / recordings.length,
          );
        }

        return {
          importedDays,
          importedRecordings,
          skippedRecordings,
          restoredFiles,
        };
      });

      merged = true;

      await connection.executeAsync(`DETACH DATABASE ${alias}`);
      attached = false;
      await removeFileIfPresent(tempPath);

      reportProgress(input.onProgress, 1);

      return result;
    } catch (error) {
      const cleanupFailures: string[] = [];

      if (attached) {
        await detachQuietly(connection, alias, cleanupFailures);
      }

      await removeFileQuietly(tempPath, cleanupFailures);

      if (!merged) {
        for (const fileName of restoredFileNames) {
          await removeFileQuietly(resolveDocumentPath(fileName), cleanupFailures);
        }
      }

      failAfterCleanup(error, cleanupFailures);
    }
  });
}
