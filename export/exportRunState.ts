import type { ExportRequest, ExportRunRequest } from './exportTypes';
import type { ExportOutcome } from './exportService';
import type { ExportFailureDescription } from './exportFailureCopy';
import { isExportCancelledReason, readExportFailure } from './exportFailureCopy';

export type ExportRunProgress = {
  percent: number;
  clipIndex: number;
  clipCount: number;
};

export type ExportRunSuccess = {
  outputPath: string;
  width: number;
  height: number;
  fps: number;
  frameCount: number;
  resolutionFallback: string | null;
  encoderFallback: string | null;
};

export type ExportSaveState =
  | { phase: 'idle' }
  | { phase: 'saving' }
  | { phase: 'saved'; fileName: string }
  | { phase: 'cancelled'; message: string }
  | { phase: 'failed'; message: string };

export type ExportRunFailure = ExportFailureDescription;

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
      finishedAt: number;
      result: ExportRunSuccess;
      save: ExportSaveState;
    }
  | {
      phase: 'failed';
      jobId: string;
      request: ExportRunRequest;
      startedAt: number;
      finishedAt: number;
      failure: ExportRunFailure;
    }
  | {
      phase: 'cancelled';
      jobId: string;
      request: ExportRunRequest;
      startedAt: number;
      finishedAt: number;
    }
  | (RunBase & { phase: 'interrupted' });

export function idleRun(): ExportRunState {
  return { phase: 'idle' };
}

export function initialExportProgress(request: ExportRequest): ExportRunProgress {
  return { percent: 0, clipIndex: 0, clipCount: Math.max(1, request.clipCount) };
}

export function beginRun(
  request: ExportRunRequest,
  jobId: string,
  nowMs: number,
): ExportRunState {
  return {
    phase: 'running',
    jobId,
    request,
    startedAt: nowMs,
    progress: initialExportProgress(request.selection),
  };
}

function normalizeProgress(
  progress: ExportRunProgress,
  clipCount: number,
): ExportRunProgress {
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
  if (state.phase !== 'running' && state.phase !== 'cancelling') {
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

export function markRunCancelling(state: ExportRunState): ExportRunState {
  if (state.phase !== 'running') {
    return state;
  }

  return { ...state, phase: 'cancelling' };
}

function toSuccess(outcome: Extract<ExportOutcome, { ok: true }>): ExportRunSuccess {
  return {
    outputPath: outcome.outputPath,
    width: outcome.width,
    height: outcome.height,
    fps: outcome.fps,
    frameCount: outcome.frameCount,
    resolutionFallback: outcome.resolutionFallback,
    encoderFallback: outcome.encoderFallback,
  };
}

export function finishRun(
  state: ExportRunState,
  outcome: ExportOutcome,
  nowMs: number,
): ExportRunState {
  if (state.phase !== 'running' && state.phase !== 'cancelling') {
    return state;
  }

  if (outcome.ok) {
    return {
      phase: 'succeeded',
      jobId: state.jobId,
      request: state.request,
      startedAt: state.startedAt,
      finishedAt: nowMs,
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
      finishedAt: nowMs,
    };
  }

  return {
    phase: 'failed',
    jobId: state.jobId,
    request: state.request,
    startedAt: state.startedAt,
    finishedAt: nowMs,
    failure: readExportFailure(outcome.reason),
  };
}

export function failRun(
  state: ExportRunState,
  failure: ExportRunFailure,
  nowMs: number,
): ExportRunState {
  if (state.phase !== 'running' && state.phase !== 'cancelling') {
    return state;
  }

  return {
    phase: 'failed',
    jobId: state.jobId,
    request: state.request,
    startedAt: state.startedAt,
    finishedAt: nowMs,
    failure,
  };
}

export function interruptRun(
  jobId: string,
  request: ExportRunRequest,
  startedAt: number,
  progress: ExportRunProgress,
): ExportRunState {
  return {
    phase: 'interrupted',
    jobId,
    request,
    startedAt,
    progress: {
      percent: Math.max(0, Math.min(100, Math.round(progress.percent))),
      clipIndex: Math.max(0, Math.round(progress.clipIndex)),
      clipCount: Math.max(1, Math.round(progress.clipCount)),
    },
  };
}

export function retryRequest(state: ExportRunState): ExportRunRequest | null {
  if (state.phase === 'failed' || state.phase === 'cancelled' || state.phase === 'interrupted') {
    return state.request;
  }

  return null;
}

export function isRunActive(state: ExportRunState): boolean {
  return state.phase === 'running' || state.phase === 'cancelling';
}

export function startSave(state: ExportRunState): ExportRunState {
  if (state.phase !== 'succeeded') {
    return state;
  }

  return { ...state, save: { phase: 'saving' } };
}

export function endSaveState(
  state: ExportRunState,
  save: ExportSaveState,
): ExportRunState {
  if (state.phase !== 'succeeded') {
    return state;
  }

  return { ...state, save };
}
