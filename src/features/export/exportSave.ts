import type { SaveFileFn, SaveFileRequest, SaveFileResult } from '../../../modules/doken-save/src';
import { SAVE_STATUS_CANCELLED, SAVE_STATUS_SAVED } from '../../../modules/doken-save/src';
import type { ExportSaveOutcome } from './exportTypes';

const EXPORT_SAVE_MIME_TYPE = 'video/mp4';

const EXPORT_SAVE_FAILED_NOTICE = '保存に失敗しました。書き出しファイルは削除しました。';

const EXPORT_SAVE_CANCELLED_NOTICE = '保存を取りやめました。書き出しファイルは削除しました。';

type ExportRemoveFileFn = (path: string) => Promise<void>;

async function removeExportOutputQuietly(
  remove: ExportRemoveFileFn,
  outputPath: string,
): Promise<void> {
  try {
    await remove(outputPath);
  } catch {
    return;
  }
}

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

function toExportSaveOutcome(result: SaveFileResult, fileName: string): ExportSaveOutcome {
  if (result.status === SAVE_STATUS_SAVED) {
    return { phase: 'saved', fileName };
  }

  if (result.status === SAVE_STATUS_CANCELLED) {
    return { phase: 'cancelled', message: EXPORT_SAVE_CANCELLED_NOTICE };
  }

  return { phase: 'failed', message: EXPORT_SAVE_FAILED_NOTICE };
}

export async function runExportSave(
  save: SaveFileFn,
  outputPath: string,
  fileName: string,
  remove: ExportRemoveFileFn,
): Promise<ExportSaveOutcome> {
  try {
    const result = await save(buildExportSaveRequest(outputPath, fileName));
    const outcome = toExportSaveOutcome(result, fileName);

    await removeExportOutputQuietly(remove, outputPath);

    return outcome;
  } catch {
    await removeExportOutputQuietly(remove, outputPath);

    return { phase: 'failed', message: EXPORT_SAVE_FAILED_NOTICE };
  }
}
