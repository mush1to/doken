import type {
  DokenFileErrorReason,
  ExportDokenResult,
  ImportDokenResult,
} from '../db/dokenFile';
import type { SaveFileResult } from '../modules/doken-save/src';

import { errorCodes, isErrorWithCode } from '@react-native-documents/picker';
import {
  DokenExportTargetExistsError,
  DokenFileError,
  DokenMissingVideoError,
} from '../db/dokenFile';
import { SAVE_STATUS_CANCELLED, SAVE_STATUS_SAVED } from '../modules/doken-save/src';
import { padTwo } from '../utils/format';
import { isBusyErrorMessage, isNotLinkedError } from '../utils/errors';
import { RETRY_LATER_NOTICE } from '../utils/notices';

export const DOKEN_FILE_EXTENSION = '.doken';

export const DOKEN_SAVE_MIME_TYPE = 'application/octet-stream';

export const DOKEN_SAVE_UNLINKED_NOTICE = 'この端末では保存先を選べません。';

export type DokenDataMode = 'idle' | 'exporting' | 'saving' | 'picking' | 'importing';

export type DokenNotice = {
  title: string;
  message: string;
};

export class DokenImportFileTypeError extends Error {
  constructor() {
    super('The picked file is not a .doken file.');
    this.name = 'DokenImportFileTypeError';
  }
}

const DOKEN_FILE_ERROR_MESSAGES: Readonly<Record<DokenFileErrorReason, string>> = {
  'file-not-found': 'ファイルが見つかりませんでした。',
  'not-sqlite': 'このファイルは .doken のバックアップではありません。',
  'missing-meta': 'このファイルは .doken のバックアップではありません。',
  'invalid-meta': 'このファイルは .doken のバックアップではありません。',
  'missing-tables': 'このファイルは .doken のバックアップではありません。',
  'unsupported-format-version': 'この .doken ファイルの形式には対応していません。',
  'unsupported-schema-version': 'この .doken ファイルはアプリのデータ形式と一致しません。',
  'broken-rows': 'バックアップの内容が不完全です。',
  'broken-videos': 'バックアップ内の動画を読み込めませんでした。',
  'invalid-file-name': 'バックアップ内のファイル名が不正です。',
  'unsupported-video-format': 'バックアップ内の動画形式に対応していません。',
  'insufficient-storage': '空き容量が足りません。余裕を持って空き容量を確保してください。',
  'archive-too-large': 'バックアップの動画が大きすぎます。',
};

export function buildDokenFileName(now: Date): string {
  const date = `${now.getFullYear()}${padTwo(now.getMonth() + 1)}${padTwo(now.getDate())}`;
  const time = `${padTwo(now.getHours())}${padTwo(now.getMinutes())}`;

  return `doken_backup_${date}_${time}${DOKEN_FILE_EXTENSION}`;
}

export function toDokenPercent(progress: number): number {
  if (!Number.isFinite(progress)) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(progress * 100)));
}

export function describeDokenDataStatus(mode: DokenDataMode, percent: number): string | null {
  if (mode === 'exporting') {
    return `書き出し中 ${percent}%`;
  }

  if (mode === 'saving') {
    return '保存先を選んでいます。';
  }

  if (mode === 'picking') {
    return 'ファイルを選んでいます。';
  }

  if (mode === 'importing') {
    return `取り込み中 ${percent}%`;
  }

  return null;
}

export function describeDokenExportResult(result: ExportDokenResult): string {
  if (result.recordingCount === 0) {
    return '動画0本のバックアップを作成しました。';
  }

  return `${result.recordingCount}本の動画をまとめました。`;
}

export function describeDokenImportResult(result: ImportDokenResult): string {
  const skipped =
    result.skippedRecordings > 0
      ? `既存の${result.skippedRecordings}本はスキップしました。`
      : '';

  if (result.importedRecordings === 0) {
    return `追加する動画はありませんでした。${skipped}`;
  }

  if (result.importedDays === 0) {
    return `動画${result.importedRecordings}本を追加しました。${skipped}`;
  }

  return `新しい日付${result.importedDays}件と動画${result.importedRecordings}本を追加しました。${skipped}`;
}

function readDokenSaveFailureMessage(reason: string): string {
  if (reason === 'size-mismatch') {
    return '保存先に最後まで書き込めませんでした。空き容量を確認してください。';
  }

  if (reason === 'open-failed' || reason === 'copy-failed') {
    return '保存先に書き込めませんでした。別の保存先を選んでください。';
  }

  if (reason === 'module-detached') {
    return '保存を続けられませんでした。もう一度お試しください。';
  }

  return '空き容量を確認して、もう一度お試しください。';
}

export function readDokenSaveNotice(
  result: SaveFileResult,
  fileName: string,
  exportResult: ExportDokenResult,
): DokenNotice {
  if (result.status === SAVE_STATUS_SAVED) {
    return {
      title: '保存しました',
      message: `${fileName} に${describeDokenExportResult(exportResult)}`,
    };
  }

  if (result.status === SAVE_STATUS_CANCELLED) {
    return {
      title: '保存を取りやめました',
      message: '保存先が選ばれなかったため、書き出しファイルは残していません。',
    };
  }

  return { title: '保存できませんでした', message: readDokenSaveFailureMessage(result.reason) };
}

export function readDokenSaveError(error: unknown): string {
  if (isNotLinkedError(error)) {
    return DOKEN_SAVE_UNLINKED_NOTICE;
  }

  if (isBusyErrorMessage(error)) {
    return 'ほかの保存が実行中です。終わってからもう一度お試しください。';
  }

  return `保存先を開けませんでした。${RETRY_LATER_NOTICE}`;
}

export function describeDokenDataError(error: unknown): string {
  if (error instanceof DokenImportFileTypeError) {
    return '.doken ファイルを選んでください。';
  }

  if (error instanceof DokenFileError) {
    return DOKEN_FILE_ERROR_MESSAGES[error.reason];
  }

  if (error instanceof DokenMissingVideoError) {
    return `端末に${error.fileNames.length}本の動画が見つからないため、書き出せません。`;
  }

  if (error instanceof DokenExportTargetExistsError) {
    return `同じ名前のファイルがすでにあります。${RETRY_LATER_NOTICE}`;
  }

  if (isErrorWithCode(error) && error.code === errorCodes.UNABLE_TO_OPEN_FILE_TYPE) {
    return '.doken ファイルを選んでください。';
  }

  return RETRY_LATER_NOTICE;
}
