import type { Recording } from "../db/daysRepository";
import { addRecording, deleteDay, deleteRecording } from "../db/daysRepository";
import { runJob } from "../db/jobLock";
import {
  RECORDINGS_DIR,
  RECORDINGS_DIR_NAME,
  copyDocumentFile,
  deleteDocumentFile,
  documentFileExists,
  ensureDirectory,
  resolveDocumentPath,
} from "./files";

export type SaveRecordingInput = {
  sourceUri: string;
  startedAt: number;
  durationMs: number;
  comment?: string;
  isMuted?: boolean;
};

const DEFAULT_EXTENSION = "mp4";
const SOURCE_EXTENSION_PATTERN = /^[a-z0-9]+$/;

const pendingSaves = new Map<string, Promise<Recording>>();

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function getSourceExtension(sourceUri: string): string {
  const withoutQuery = sourceUri.split(/[?#]/)[0];
  const lastSegment = withoutQuery.slice(withoutQuery.lastIndexOf("/") + 1);
  const dotIndex = lastSegment.lastIndexOf(".");

  if (dotIndex <= 0) {
    return DEFAULT_EXTENSION;
  }

  const extension = lastSegment.slice(dotIndex + 1).toLowerCase();

  return SOURCE_EXTENSION_PATTERN.test(extension) ? extension : DEFAULT_EXTENSION;
}

function createRecordingFileName(startedAt: number, sourceUri: string): string {
  const random = Math.random().toString(36).slice(2, 10);

  return `${RECORDINGS_DIR_NAME}/${startedAt}-${random}.${getSourceExtension(sourceUri)}`;
}

async function removeFileIfPresent(absolutePath: string): Promise<void> {
  if (await documentFileExists(absolutePath)) {
    await deleteDocumentFile(absolutePath);
  }
}

async function failWithCleanup(error: unknown, absolutePath: string): Promise<never> {
  try {
    await removeFileIfPresent(absolutePath);
  } catch (cleanupError) {
    throw new Error(
      `Recording save failed: ${describeError(error)}. The copied file ${absolutePath} could not be removed: ${describeError(cleanupError)}`,
      { cause: cleanupError },
    );
  }

  throw error;
}

export async function saveRecording(
  input: SaveRecordingInput,
): Promise<Recording> {
  const fileName = createRecordingFileName(input.startedAt, input.sourceUri);
  const absolutePath = resolveDocumentPath(fileName);

  await ensureDirectory(RECORDINGS_DIR);

  try {
    await copyDocumentFile(input.sourceUri, absolutePath);
  } catch (error) {
    return failWithCleanup(error, absolutePath);
  }

  try {
    return await addRecording({
      startedAt: input.startedAt,
      durationMs: input.durationMs,
      comment: input.comment,
      fileName,
      isMuted: input.isMuted,
    });
  } catch (error) {
    return failWithCleanup(error, absolutePath);
  }
}

export function saveRecordingOnce(input: SaveRecordingInput): Promise<Recording> {
  const pending = pendingSaves.get(input.sourceUri);

  if (pending !== undefined) {
    return pending;
  }

  const task = runJob(() => saveRecording(input));
  pendingSaves.set(input.sourceUri, task);

  void task.then(
    () => {
      pendingSaves.delete(input.sourceUri);
    },
    () => {
      pendingSaves.delete(input.sourceUri);
    },
  );

  return task;
}

export async function recordingSourceExists(sourceUri: string): Promise<boolean> {
  if (sourceUri.length === 0) {
    return false;
  }

  return documentFileExists(sourceUri);
}

export type RecordingRemovalStage = 'rows' | 'files';

export class RecordingRemovalError extends Error {
  readonly stage: RecordingRemovalStage;

  constructor(stage: RecordingRemovalStage, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'RecordingRemovalError';
    this.stage = stage;
  }
}

export async function removeRecording(
  dayId: string,
  recordingId: string,
): Promise<void> {
  let fileName: string | null;

  try {
    fileName = await deleteRecording(dayId, recordingId);
  } catch (error) {
    throw new RecordingRemovalError(
      'rows',
      `The recording ${recordingId} could not be deleted: ${describeError(error)}`,
      { cause: error },
    );
  }

  if (fileName === null) {
    return;
  }

  try {
    await removeFileIfPresent(resolveDocumentPath(fileName));
  } catch (error) {
    throw new RecordingRemovalError(
      'files',
      `The recording row was deleted, but the file ${fileName} could not be removed: ${describeError(error)}`,
      { cause: error },
    );
  }
}

export type DayRemovalStage = "rows" | "files";

export class DayRemovalError extends Error {
  readonly stage: DayRemovalStage;

  constructor(stage: DayRemovalStage, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "DayRemovalError";
    this.stage = stage;
  }
}

export async function removeDay(dayId: string): Promise<void> {
  let fileNames: string[];

  try {
    fileNames = await deleteDay(dayId);
  } catch (error) {
    throw new DayRemovalError(
      "rows",
      `The day ${dayId} could not be deleted: ${describeError(error)}`,
      { cause: error },
    );
  }

  const remainingFileNames: string[] = [];

  for (const fileName of fileNames) {
    try {
      await removeFileIfPresent(resolveDocumentPath(fileName));
    } catch (error) {
      remainingFileNames.push(`${fileName} (${describeError(error)})`);
    }
  }

  if (remainingFileNames.length > 0) {
    throw new DayRemovalError(
      "files",
      `The day rows were deleted, but these files could not be removed: ${remainingFileNames.join("; ")}`,
    );
  }
}
