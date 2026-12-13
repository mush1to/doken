import type { Recording } from '../db/daysRepository';
import { addRecording, deleteDay, deleteRecording } from '../db/daysRepository';
import { runJob } from '../db/jobLock';
import {
  RECORDINGS_DIR,
  copyDocumentFile,
  describeError,
  documentFileExists,
  ensureDirectory,
  removeFileIfPresent,
  resolveDocumentPath,
} from './files';
import { createRecordingFileName, getRecordingFileExtension } from './recordingFile';

export type SaveRecordingInput = {
  sourceUri: string;
  startedAt: number;
  durationMs: number;
  comment?: string;
  isMuted?: boolean;
};

const DEFAULT_EXTENSION = 'mp4';
const SOURCE_EXTENSION_PATTERN = /^[a-z0-9]+$/;

const pendingSaves = new Map<string, Promise<Recording>>();

type FileRemovalFailure = {
  fileName: string;
  error: unknown;
};

function getSourceExtension(sourceUri: string): string {
  const extension = getRecordingFileExtension(sourceUri.split(/[?#]/)[0]);

  return SOURCE_EXTENSION_PATTERN.test(extension) ? extension : DEFAULT_EXTENSION;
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

async function removeRowsOrThrow<Result>(
  removeRows: () => Promise<Result>,
  createError: (cause: unknown) => Error,
): Promise<Result> {
  try {
    return await removeRows();
  } catch (error) {
    throw createError(error);
  }
}

async function removeFiles(fileNames: readonly string[]): Promise<FileRemovalFailure[]> {
  const failures: FileRemovalFailure[] = [];

  for (const fileName of fileNames) {
    try {
      await removeFileIfPresent(resolveDocumentPath(fileName));
    } catch (error) {
      failures.push({ fileName, error });
    }
  }

  return failures;
}

export async function saveRecording(input: SaveRecordingInput): Promise<Recording> {
  const fileName = createRecordingFileName(input.startedAt, getSourceExtension(input.sourceUri));
  const absolutePath = resolveDocumentPath(fileName);

  await ensureDirectory(RECORDINGS_DIR);

  try {
    await copyDocumentFile(input.sourceUri, absolutePath);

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

  const clearPendingSave = () => {
    pendingSaves.delete(input.sourceUri);
  };

  const task = runJob(() => saveRecording(input));
  pendingSaves.set(input.sourceUri, task);

  void task.then(clearPendingSave, clearPendingSave);

  return task;
}

export async function recordingSourceExists(sourceUri: string): Promise<boolean> {
  if (sourceUri.length === 0) {
    return false;
  }

  return documentFileExists(sourceUri);
}

export type RemovalStage = 'rows' | 'files';

export class RemovalError extends Error {
  readonly stage: RemovalStage;

  constructor(name: string, stage: RemovalStage, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = name;
    this.stage = stage;
  }
}

export type RecordingRemovalStage = RemovalStage;

export class RecordingRemovalError extends RemovalError {
  constructor(stage: RecordingRemovalStage, message: string, options?: ErrorOptions) {
    super('RecordingRemovalError', stage, message, options);
  }
}

export async function removeRecording(dayId: string, recordingId: string): Promise<void> {
  const createRowsError = (cause: unknown) =>
    new RecordingRemovalError(
      'rows',
      `The recording ${recordingId} could not be deleted: ${describeError(cause)}`,
      { cause },
    );

  const fileName = await removeRowsOrThrow(
    () => deleteRecording(dayId, recordingId),
    createRowsError,
  );

  if (fileName === null) {
    return;
  }

  const [failure] = await removeFiles([fileName]);

  if (failure !== undefined) {
    throw new RecordingRemovalError(
      'files',
      `The recording row was deleted, but the file ${failure.fileName} could not be removed: ${describeError(failure.error)}`,
      { cause: failure.error },
    );
  }
}

export type DayRemovalStage = RemovalStage;

export class DayRemovalError extends RemovalError {
  constructor(stage: DayRemovalStage, message: string, options?: ErrorOptions) {
    super('DayRemovalError', stage, message, options);
  }
}

export async function removeDay(dayId: string): Promise<void> {
  const createRowsError = (cause: unknown) =>
    new DayRemovalError('rows', `The day ${dayId} could not be deleted: ${describeError(cause)}`, {
      cause,
    });

  const fileNames = await removeRowsOrThrow(() => deleteDay(dayId), createRowsError);

  const failures = await removeFiles(fileNames);

  if (failures.length > 0) {
    throw new DayRemovalError(
      'files',
      `The day rows were deleted, but these files could not be removed: ${failures.map((failure) => `${failure.fileName} (${describeError(failure.error)})`).join('; ')}`,
    );
  }
}
