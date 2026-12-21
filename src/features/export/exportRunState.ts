import type {
  ExportRunRequest,
  ExportRunProgress,
  ExportRunSuccess,
  ExportSaveState,
} from './exportTypes';
import type { ExportOutcome } from './exportService';
import type { ExportFailureDescription } from './exportFailureCopy';
import { isExportCancelledReason, readExportFailure } from './exportFailureCopy';

export type { ExportRunProgress, ExportRunSuccess, ExportSaveState };

type ExportRunFailure = ExportFailureDescription;

type RunBase = {
  jobId: string;
  request: ExportRunRequest;
  startedAt: number;
  progress: ExportRunProgress;
};

export type ExportRunState =
  | { phase: 'idle' }
  | (RunBase & { phase: 'running' })
  | (RunBase & { phase: 'cancelling' })
  | {
      phase: 'succeeded';
      jobId: string;
      request: ExportRunRequest;
      startedAt: number;
      result: ExportRunSuccess;
      save: ExportSaveState;
    }
  | {
      phase: 'failed';
      jobId: string;
      request: ExportRunRequest;
      startedAt: number;
      failure: ExportRunFailure;
    }
  | {
      phase: 'cancelled';
      jobId: string;
      request: ExportRunRequest;
      startedAt: number;
    }
  | (RunBase & { phase: 'interrupted' });

export function idleRun(): ExportRunState {
  return { phase: 'idle' };
}

export function emptyExportProgress(clipCount: number): ExportRunProgress {
  return { percent: 0, clipIndex: 0, clipCount: Math.max(1, clipCount) };
}

export function beginRun(request: ExportRunRequest, jobId: string, nowMs: number): ExportRunState {
  return {
    phase: 'running',
    jobId,
    request,
    startedAt: nowMs,
    progress: emptyExportProgress(request.selection.clipCount),
  };
}

function normalizeProgress(progress: ExportRunProgress, clipCount: number): ExportRunProgress {
  const total = progress.clipCount > 0 ? Math.round(progress.clipCount) : Math.max(1, clipCount);
  const percent = Number.isFinite(progress.percent)
    ? Math.max(0, Math.min(100, Math.round(progress.percent)))
    : 0;
  const index = Number.isFinite(progress.clipIndex) ? Math.round(progress.clipIndex) : 0;

  return {
    percent,
    clipIndex: Math.max(0, Math.min(total - 1, index)),
    clipCount: total,
  };
}

export function applyRunProgress(
  state: ExportRunState,
  jobId: string,
  progress: ExportRunProgress,
): ExportRunState {
  if (!isRunActive(state)) {
    return state;
  }

  if (state.jobId !== jobId) {
    return state;
  }

  const next = normalizeProgress(progress, state.request.selection.clipCount);
  const merged: ExportRunProgress = {
    percent: Math.max(state.progress.percent, next.percent),
    clipIndex: Math.max(state.progress.clipIndex, next.clipIndex),
    clipCount: next.clipCount,
  };

  if (
    merged.percent === state.progress.percent &&
    merged.clipIndex === state.progress.clipIndex &&
    merged.clipCount === state.progress.clipCount
  ) {
    return state;
  }

  return { ...state, progress: merged };
}

export function markRunCancelling(
  state: Extract<ExportRunState, { phase: 'running' }>,
): Extract<ExportRunState, { phase: 'cancelling' }> {
  return { ...state, phase: 'cancelling' };
}

function toSuccess(outcome: Extract<ExportOutcome, { ok: true }>): ExportRunSuccess {
  return {
    outputPath: outcome.outputPath,
    width: outcome.width,
    height: outcome.height,
    fps: outcome.fps,
    frameCount: outcome.frameCount,
  };
}

export function finishRun(state: ExportRunState, outcome: ExportOutcome): ExportRunState {
  if (!isRunActive(state)) {
    return state;
  }

  if (outcome.ok) {
    return {
      phase: 'succeeded',
      jobId: state.jobId,
      request: state.request,
      startedAt: state.startedAt,
      result: toSuccess(outcome),
      save: { phase: 'idle' },
    };
  }

  if (isExportCancelledReason(outcome.reason)) {
    return {
      phase: 'cancelled',
      jobId: state.jobId,
      request: state.request,
      startedAt: state.startedAt,
    };
  }

  return {
    phase: 'failed',
    jobId: state.jobId,
    request: state.request,
    startedAt: state.startedAt,
    failure: readExportFailure(outcome.reason),
  };
}

export function failRun(state: ExportRunState, failure: ExportRunFailure): ExportRunState {
  if (!isRunActive(state)) {
    return state;
  }

  return {
    phase: 'failed',
    jobId: state.jobId,
    request: state.request,
    startedAt: state.startedAt,
    failure,
  };
}

export function retryRequest(state: ExportRunState): ExportRunRequest | null {
  if (state.phase === 'failed' || state.phase === 'cancelled' || state.phase === 'interrupted') {
    return state.request;
  }

  return null;
}

export function isRunActive(
  state: ExportRunState,
): state is Extract<ExportRunState, { phase: 'running' | 'cancelling' }> {
  return state.phase === 'running' || state.phase === 'cancelling';
}

export function startSave(state: ExportRunState): ExportRunState {
  if (state.phase !== 'succeeded') {
    return state;
  }

  return { ...state, save: { phase: 'saving' } };
}

export function endSaveState(state: ExportRunState, save: ExportSaveState): ExportRunState {
  if (state.phase !== 'succeeded') {
    return state;
  }

  return { ...state, save };
}
