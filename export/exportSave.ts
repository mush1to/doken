import type { SaveFileRequest, SaveFileResult } from '../modules/doken-save/src/NativeDokenSave';
import { SAVE_STATUS_CANCELLED, SAVE_STATUS_SAVED } from '../modules/doken-save/src';
import type { ExportSaveOutcome } from './exportTypes';
import { isNotLinkedError } from '../utils/errors';

export type { ExportSaveOutcome };

export const EXPORT_SAVE_MIME_TYPE = 'video/mp4';

export const EXPORT_SAVE_FAILED_NOTICE =
  '保存に失敗しました。動画はアプリ内の書き出しフォルダに残っています。';

export const EXPORT_SAVE_CANCELLED_NOTICE =
  '保存を取りやめました。動画はアプリ内の書き出しフォルダに残っています。';

export const EXPORT_SAVE_UNLINKED_NOTICE =
  'この端末では保存先を選べません。動画はアプリ内の書き出しフォルダに残っています。';

export type ExportSaveFn = (request: SaveFileRequest) => Promise<SaveFileResult>;

export function buildExportSaveRequest(
  outputPath: string,
  fileName: string,
  mimeType: string = EXPORT_SAVE_MIME_TYPE,
): SaveFileRequest {
  return { sourcePath: outputPath, fileName, mimeType };
}

export function buildExportSaveFileName(dayId: string): string {
  return `${dayId}.mp4`;
}

export function toExportSaveOutcome(
  result: SaveFileResult | null | undefined,
  fileName: string,
): ExportSaveOutcome {
  if (result === null || result === undefined) {
    return { phase: 'failed', message: EXPORT_SAVE_FAILED_NOTICE };
  }

  if (result.status === SAVE_STATUS_SAVED) {
    return { phase: 'saved', fileName };
  }

  if (result.status === SAVE_STATUS_CANCELLED) {
    return { phase: 'cancelled', message: EXPORT_SAVE_CANCELLED_NOTICE };
  }

  return { phase: 'failed', message: EXPORT_SAVE_FAILED_NOTICE };
}

export function readSaveErrorNotice(error: unknown): string {
  if (isNotLinkedError(error)) {
    return EXPORT_SAVE_UNLINKED_NOTICE;
  }

  return EXPORT_SAVE_FAILED_NOTICE;
}

export async function runExportSave(
  save: ExportSaveFn,
  outputPath: string,
  fileName: string,
): Promise<ExportSaveOutcome> {
  try {
    const result = await save(buildExportSaveRequest(outputPath, fileName));

    return toExportSaveOutcome(result, fileName);
  } catch (error) {
    return { phase: 'failed', message: readSaveErrorNotice(error) };
  }
}
