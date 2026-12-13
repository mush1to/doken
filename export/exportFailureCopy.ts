import { isNotLinkedError } from '../utils/errors';
import { RETRY_LATER_NOTICE } from '../utils/notices';

export type ExportFailureKind =
  | 'busy'
  | 'cancelled'
  | 'no-clips'
  | 'clip-unavailable'
  | 'invalid-format'
  | 'no-encoder'
  | 'encode-failed'
  | 'normalize-failed'
  | 'verification-failed'
  | 'output-unavailable'
  | 'encode-missing'
  | 'foreground-denied'
  | 'foreground-timeout'
  | 'unknown';

export const EXPORT_FAILURE_FALLBACK = `書き出しに失敗しました。${RETRY_LATER_NOTICE}`;

export const EXPORT_BUSY_NOTICE =
  'ほかの書き出しが実行中です。終わってからもう一度お試しください。';

export const EXPORT_CANCELLED_NOTICE = '書き出しを中止しました。';

export const EXPORT_UNLINKED_NOTICE =
  'この端末では書き出しを使えません。アプリを入れ直してお試しください。';

const FAILURE_MESSAGES: Readonly<Record<ExportFailureKind, string>> = {
  busy: EXPORT_BUSY_NOTICE,
  cancelled: EXPORT_CANCELLED_NOTICE,
  'no-clips': '書き出すクリップがありません。クリップを選び直してください。',
  'clip-unavailable': '書き出せないクリップが含まれています。クリップを選び直してください。',
  'invalid-format': 'クリップの解像度かフレームレートを取得できませんでした。',
  'no-encoder':
    'この端末で使えるエンコーダーが見つかりませんでした。解像度かフレームレートを変えてお試しください。',
  'encode-failed':
    'クリップの結合とエンコードに失敗しました。クリップを減らして再試行してください。',
  'normalize-failed': 'クリップのフレームレートを書き出し用にそろえられませんでした。',
  'verification-failed':
    '書き出した動画の確認に失敗しました。クリップを減らして再試行してください。',
  'output-unavailable': '書き出した動画を保存できませんでした。空き容量を確認してください。',
  'encode-missing': '書き出した動画の読み出しに失敗しました。',
  'foreground-denied':
    'バックグラウンドでの書き出しを開始できませんでした。アプリを開いたまま再試行してください。',
  'foreground-timeout':
    '制限時間内に書き出しが終わりませんでした。クリップを減らして再試行してください。',
  unknown: EXPORT_FAILURE_FALLBACK,
};

export const EXPORT_REASON_CODES = {
  normalizeFailed: 'frame-rate-normalize-failed',
  verificationFailed: 'cfr-verification-failed',
  outputCommitFailed: 'output-commit-failed',
  outputUnavailable: 'output-unavailable',
  encodeMissing: 'encode-output-missing',
  encodeEmpty: 'encode-output-empty',
  exportError: 'export-error',
  finishFailed: 'finish-failed',
  startFailed: 'start-failed',
  noEncoder: 'no-encoder',
  clipUnavailable: 'clip-unavailable',
  invalidFormat: 'invalid-format',
  noClips: 'no-clips',
  cancelled: 'cancelled',
  foregroundDenied: 'foreground-denied',
  foregroundTimeout: 'foreground-timeout',
  busy: 'doken-export-busy',
} as const;

const FAILURE_PREFIXES: readonly { prefix: string; kind: ExportFailureKind }[] = [
  { prefix: EXPORT_REASON_CODES.normalizeFailed, kind: 'normalize-failed' },
  { prefix: EXPORT_REASON_CODES.verificationFailed, kind: 'verification-failed' },
  { prefix: EXPORT_REASON_CODES.outputCommitFailed, kind: 'output-unavailable' },
  { prefix: EXPORT_REASON_CODES.outputUnavailable, kind: 'output-unavailable' },
  { prefix: EXPORT_REASON_CODES.encodeMissing, kind: 'encode-missing' },
  { prefix: EXPORT_REASON_CODES.encodeEmpty, kind: 'encode-missing' },
  { prefix: EXPORT_REASON_CODES.exportError, kind: 'encode-failed' },
  { prefix: EXPORT_REASON_CODES.finishFailed, kind: 'encode-failed' },
  { prefix: EXPORT_REASON_CODES.startFailed, kind: 'encode-failed' },
  { prefix: EXPORT_REASON_CODES.noEncoder, kind: 'no-encoder' },
  { prefix: EXPORT_REASON_CODES.clipUnavailable, kind: 'clip-unavailable' },
  { prefix: EXPORT_REASON_CODES.invalidFormat, kind: 'invalid-format' },
  { prefix: EXPORT_REASON_CODES.noClips, kind: 'no-clips' },
  { prefix: EXPORT_REASON_CODES.cancelled, kind: 'cancelled' },
  { prefix: EXPORT_REASON_CODES.foregroundDenied, kind: 'foreground-denied' },
  { prefix: EXPORT_REASON_CODES.foregroundTimeout, kind: 'foreground-timeout' },
  { prefix: EXPORT_REASON_CODES.busy, kind: 'busy' },
];

export function classifyExportFailure(reason: string): ExportFailureKind {
  const normalized = reason.trim().toLowerCase();

  if (normalized.length === 0) {
    return 'unknown';
  }

  const match = FAILURE_PREFIXES.find(
    (candidate) =>
      normalized === candidate.prefix ||
      normalized.startsWith(`${candidate.prefix}:`) ||
      normalized.startsWith(`${candidate.prefix}-`),
  );

  return match === undefined ? 'unknown' : match.kind;
}

export function readExportFailure(reason: string): ExportFailureDescription {
  const kind = classifyExportFailure(reason);

  return { kind, message: FAILURE_MESSAGES[kind] };
}

export function isExportBusyReason(reason: string): boolean {
  return reason.trim().toLowerCase() === EXPORT_REASON_CODES.busy;
}

export function isExportCancelledReason(reason: string): boolean {
  return classifyExportFailure(reason) === 'cancelled';
}

export function readNativeErrorCode(error: unknown): string {
  if (error === null || typeof error !== 'object') {
    return '';
  }

  const code = (error as { code?: unknown }).code;

  return typeof code === 'string' ? code : '';
}

export type ExportFailureDescription = {
  kind: ExportFailureKind;
  message: string;
};

export function readExportStartFailure(error: unknown): ExportFailureDescription {
  const code = readNativeErrorCode(error);

  if (isExportBusyReason(code)) {
    return { kind: 'busy', message: EXPORT_BUSY_NOTICE };
  }

  if (isNotLinkedError(error)) {
    return { kind: 'unknown', message: EXPORT_UNLINKED_NOTICE };
  }

  return { kind: 'unknown', message: EXPORT_FAILURE_FALLBACK };
}
