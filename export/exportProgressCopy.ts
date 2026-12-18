import type { ExportRunState, ExportRunProgress } from './exportRunState';
import type { ExportRunSuccess, ExportSaveState } from './exportRunState';
import { formatDurationClock } from '../utils/format';

export type ExportModalAction = 'cancel' | 'retry' | 'save' | 'close';

export type ExportModalView =
  | {
      kind: 'progress';
      title: string;
      percent: number;
      stage: string;
      elapsed: string;
      actions: ExportModalAction[];
    }
  | {
      kind: 'success';
      title: string;
      detail: string;
      saveNote: string | null;
      saveTone: 'none' | 'error';
      hint: string | null;
      actions: ExportModalAction[];
    }
  | {
      kind: 'failure';
      title: string;
      message: string;
      actions: ExportModalAction[];
    }
  | {
      kind: 'cancelled';
      title: string;
      message: string;
      actions: ExportModalAction[];
    }
  | {
      kind: 'interrupted';
      title: string;
      message: string;
      percent: number;
      stage: string;
      actions: ExportModalAction[];
    };

const EXPORT_PROGRESS_TITLE = '書き出し中';

const EXPORT_CANCELLING_TITLE = '書き出しを中止しています';

const EXPORT_SUCCESS_TITLE = '書き出しが完了しました';

const EXPORT_SAVE_HINT = '保存先を選ぶと、書き出しファイルは削除されます。';

const EXPORT_FAILURE_TITLE = '書き出しに失敗しました';

const EXPORT_CANCELLED_TITLE = '書き出しを中止しました';

const EXPORT_INTERRUPTED_TITLE = '前回の書き出しは中断しました';

function formatExportElapsed(elapsedMs: number): string {
  return formatDurationClock(elapsedMs, '00:00', 'floor');
}

function describeExportStage(progress: ExportRunProgress): string {
  const total = progress.clipCount;
  const index = Math.min(total, Math.max(1, progress.clipIndex + 1));

  return `クリップ ${index} / ${total}`;
}

function describeExportResultDetail(result: ExportRunSuccess): string {
  const size =
    result.width > 0 && result.height > 0 ? `${result.width}×${result.height}` : '解像度不明';
  const rate = result.fps > 0 ? `${result.fps}fps` : 'fps 不明';

  return `${size} / ${rate}・${result.frameCount}フレーム`;
}

function describeExportSaveState(save: ExportSaveState): {
  note: string | null;
  tone: 'none' | 'error';
} {
  if (save.phase === 'saved') {
    return { note: `保存しました（${save.fileName}）`, tone: 'none' };
  }

  if (save.phase === 'cancelled') {
    return { note: save.message, tone: 'none' };
  }

  if (save.phase === 'failed') {
    return { note: save.message, tone: 'error' };
  }

  return { note: null, tone: 'none' };
}

export function resolveExportModalView(
  state: ExportRunState,
  nowMs: number,
): ExportModalView | null {
  if (state.phase === 'idle') {
    return null;
  }

  if (state.phase === 'running' || state.phase === 'cancelling') {
    const elapsed = Math.max(0, nowMs - state.startedAt);
    const cancelling = state.phase === 'cancelling';

    return {
      kind: 'progress',
      title: cancelling ? EXPORT_CANCELLING_TITLE : EXPORT_PROGRESS_TITLE,
      percent: state.progress.percent,
      stage: describeExportStage(state.progress),
      elapsed: formatExportElapsed(elapsed),
      actions: ['cancel'],
    };
  }

  if (state.phase === 'succeeded') {
    const save = describeExportSaveState(state.save);
    const savePending = state.save.phase === 'idle';
    const saving = state.save.phase === 'saving';

    return {
      kind: 'success',
      title: EXPORT_SUCCESS_TITLE,
      detail: describeExportResultDetail(state.result),
      saveNote: save.note,
      saveTone: save.tone,
      hint: savePending ? EXPORT_SAVE_HINT : null,
      actions: saving ? [] : savePending ? ['save', 'close'] : ['close'],
    };
  }

  if (state.phase === 'failed') {
    return {
      kind: 'failure',
      title: EXPORT_FAILURE_TITLE,
      message: state.failure.message,
      actions: ['retry', 'close'],
    };
  }

  if (state.phase === 'cancelled') {
    return {
      kind: 'cancelled',
      title: EXPORT_CANCELLED_TITLE,
      message: '途中までのファイルは残していません。同じ設定でやり直せます。',
      actions: ['retry', 'close'],
    };
  }

  return {
    kind: 'interrupted',
    title: EXPORT_INTERRUPTED_TITLE,
    message: 'アプリが終了したため書き出しは途中で止まりました。自動では再開しません。',
    percent: state.progress.percent,
    stage: describeExportStage(state.progress),
    actions: ['retry', 'close'],
  };
}
