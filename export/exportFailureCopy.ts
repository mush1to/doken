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

export const EXPORT_FAILURE_FALLBACK =
  '書き出しに失敗しました。時間をおいてもう一度お試しください。';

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
  'encode-failed': 'クリップの結合とエンコードに失敗しました。クリップを減らして再試行してください。',
  'normalize-failed': 'クリップのフレームレートを書き出し用にそろえられませんでした。',
  'verification-failed': '書き出した動画の確認に失敗しました。クリップを減らして再試行してください。',
  'output-unavailable': '書き出した動画を保存できませんでした。空き容量を確認してください。',
  'encode-missing': '書き出した動画の読み出しに失敗しました。',
  'foreground-denied':
    'バックグラウンドでの書き出しを開始できませんでした。アプリを開いたまま再試行してください。',
  'foreground-timeout': '制限時間内に書き出しが終わりませんでした。クリップを減らして再試行してください。',
  unknown: EXPORT_FAILURE_FALLBACK,
};

const FAILURE_PREFIXES: readonly { prefix: string; kind: ExportFailureKind }[] = [
  { prefix: 'frame-rate-normalize-failed', kind: 'normalize-failed' },
  { prefix: 'cfr-verification-failed', kind: 'verification-failed' },
  { prefix: 'output-commit-failed', kind: 'output-unavailable' },
  { prefix: 'output-unavailable', kind: 'output-unavailable' },
  { prefix: 'encode-output-missing', kind: 'encode-missing' },
  { prefix: 'encode-output-empty', kind: 'encode-missing' },
  { prefix: 'export-error', kind: 'encode-failed' },
  { prefix: 'finish-failed', kind: 'encode-failed' },
  { prefix: 'start-failed', kind: 'encode-failed' },
  { prefix: 'no-encoder', kind: 'no-encoder' },
  { prefix: 'clip-unavailable', kind: 'clip-unavailable' },
  { prefix: 'invalid-format', kind: 'invalid-format' },
  { prefix: 'no-clips', kind: 'no-clips' },
  { prefix: 'cancelled', kind: 'cancelled' },
  { prefix: 'foreground-denied', kind: 'foreground-denied' },
  { prefix: 'foreground-timeout', kind: 'foreground-timeout' },
  { prefix: 'doken-export-busy', kind: 'busy' },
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

  return { kind, message: FAILURE_MESSAGES[kind], reason };
}

export function isExportBusyReason(reason: string): boolean {
  return reason.trim().toLowerCase() === 'doken-export-busy';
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
  reason: string;
};

export function readExportStartFailure(error: unknown): ExportFailureDescription {
  const code = readNativeErrorCode(error);
  const message = error instanceof Error ? error.message : '';
  const reason = message.length > 0 ? message : code;

  if (isExportBusyReason(code)) {
    return { kind: 'busy', message: EXPORT_BUSY_NOTICE, reason };
  }

  if (message.includes('not linked')) {
    return { kind: 'unknown', message: EXPORT_UNLINKED_NOTICE, reason };
  }

  return { kind: 'unknown', message: EXPORT_FAILURE_FALLBACK, reason };
}
