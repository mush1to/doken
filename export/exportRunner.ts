import type { ExportRunRequest } from './exportTypes';
import type { ExportOutcome, ExportProgress } from './exportService';
import type { ExportJournal } from './exportJournal';
import { EXPORT_JOURNAL_VERSION } from './exportJournal';
import type { ExportRunState } from './exportRunState';
import type { ExportSaveState } from './exportRunState';
import {
  applyRunProgress,
  beginRun,
  endSaveState,
  failRun,
  finishRun,
  idleRun,
  isRunActive,
  markRunCancelling,
  retryRequest,
  startSave,
} from './exportRunState';
import { readExportStartFailure } from './exportFailureCopy';
import { buildExportJobId } from './exportService';

export type ExportRunnerDeps = {
  start: (
    request: ExportRunRequest,
    jobId: string,
    onNativeSubmit: () => void,
  ) => Promise<ExportOutcome>;
  cancel: (jobId: string) => void;
  subscribe: (handler: (progress: ExportProgress) => void) => { remove: () => void };
  journal: ExportJournal;
  recordFailure: (reason: string) => void;
  cleanup: () => void;
  now: () => number;
};

export type ExportRunner = {
  read: () => ExportRunState;
  subscribe: (listener: (state: ExportRunState) => void) => () => void;
  restore: () => ExportRunState;
  begin: (request: ExportRunRequest) => void;
  cancel: () => void;
  retry: () => void;
  reset: () => void;
  startSave: () => void;
  endSave: (save: ExportSaveState) => void;
};

type ProgressSubscription = { remove: () => void };

type MutableRunner = {
  state: ExportRunState;
  progressSubscription: ProgressSubscription | null;
  pendingCancel: boolean;
  nativeSubmitted: boolean;
};

export function createExportRunner(deps: ExportRunnerDeps): ExportRunner {
  const listeners = new Set<(state: ExportRunState) => void>();
  const inner: MutableRunner = {
    state: idleRun(),
    progressSubscription: null,
    pendingCancel: false,
    nativeSubmitted: false,
  };

  const emit = () => {
    const state = inner.state;

    listeners.forEach((listener) => {
      listener(state);
    });
  };

  const setState = (next: ExportRunState) => {
    if (next === inner.state) {
      return;
    }

    inner.state = next;
    emit();
  };

  const detachProgress = () => {
    inner.progressSubscription?.remove();
    inner.progressSubscription = null;
  };

  const persist = (state: ExportRunState) => {
    if (state.phase === 'running' || state.phase === 'cancelling') {
      deps.journal.write({
        version: EXPORT_JOURNAL_VERSION,
        jobId: state.jobId,
        request: state.request,
        startedAt: state.startedAt,
        progress: state.progress,
      });

      return;
    }

    deps.journal.clear();
  };

  const apply = (next: ExportRunState) => {
    setState(next);
    persist(next);
  };

  const finish = (outcome: ExportOutcome) => {
    inner.pendingCancel = false;
    inner.nativeSubmitted = false;
    detachProgress();

    if (!outcome.ok) {
      console.warn('[export] ' + outcome.reason);
      deps.recordFailure(outcome.reason);
    }

    apply(finishRun(inner.state, outcome, deps.now()));
    deps.cleanup();
  };

  const handleProgress = (progress: ExportProgress) => {
    if (!isRunActive(inner.state)) {
      return;
    }

    const next = applyRunProgress(inner.state, progress.jobId, {
      percent: progress.percent,
      clipIndex: progress.clipIndex,
      clipCount: progress.clipCount,
    });

    if (next !== inner.state) {
      apply(next);
    }
  };

  const start = (request: ExportRunRequest, jobId: string) => {
    detachProgress();
    inner.pendingCancel = false;
    inner.nativeSubmitted = false;
    inner.progressSubscription = deps.subscribe(handleProgress);
    apply(beginRun(request, jobId, deps.now()));

    const onNativeSubmit = () => {
      inner.nativeSubmitted = true;

      if (inner.pendingCancel) {
        inner.pendingCancel = false;
        deps.cancel(jobId);
      }
    };

    let pending: Promise<ExportOutcome>;

    try {
      pending = deps.start(request, jobId, onNativeSubmit);
    } catch (error) {
      detachProgress();
      inner.pendingCancel = false;
      inner.nativeSubmitted = false;
      apply(failRun(inner.state, readExportStartFailure(error), deps.now()));

      return;
    }

    void pending.then(
      (outcome) => {
        finish(outcome);
      },
      (error: unknown) => {
        detachProgress();
        inner.pendingCancel = false;
        inner.nativeSubmitted = false;
        apply(failRun(inner.state, readExportStartFailure(error), deps.now()));
      },
    );
  };

  return {
    read() {
      return inner.state;
    },

    subscribe(listener) {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },

    restore() {
      if (isRunActive(inner.state)) {
        return inner.state;
      }

      const record = deps.journal.read();

      if (record === null) {
        return inner.state;
      }

      const current = inner.state;

      if (
        current.phase === 'interrupted' &&
        current.jobId === record.jobId &&
        current.startedAt === record.startedAt
      ) {
        return current;
      }

      setState({
        phase: 'interrupted',
        jobId: record.jobId,
        request: record.request,
        startedAt: record.startedAt,
        progress: record.progress,
      });

      return inner.state;
    },

    begin(request) {
      if (isRunActive(inner.state)) {
        return;
      }

      const nowMs = deps.now();
      const jobId = buildExportJobId(request.selection.dayId, request.selection.clipIds, nowMs);

      start(request, jobId);
    },

    cancel() {
      const current = inner.state;

      if (current.phase === 'cancelling') {
        if (!inner.nativeSubmitted) {
          inner.pendingCancel = true;

          return;
        }

        deps.cancel(current.jobId);

        return;
      }

      if (current.phase !== 'running') {
        return;
      }

      setState(markRunCancelling(current));

      if (!inner.nativeSubmitted) {
        inner.pendingCancel = true;

        return;
      }

      deps.cancel(current.jobId);
    },

    retry() {
      const request = retryRequest(inner.state);

      if (request === null) {
        return;
      }

      if (isRunActive(inner.state)) {
        return;
      }

      const nowMs = deps.now();

      start(request, buildExportJobId(request.selection.dayId, request.selection.clipIds, nowMs));
    },

    reset() {
      if (isRunActive(inner.state)) {
        return;
      }

      detachProgress();
      inner.pendingCancel = false;
      inner.nativeSubmitted = false;
      deps.journal.clear();
      setState(idleRun());
      deps.cleanup();
    },

    startSave() {
      const next = startSave(inner.state);

      if (next !== inner.state) {
        setState(next);
      }
    },

    endSave(save) {
      const next = endSaveState(inner.state, save);

      if (next !== inner.state) {
        setState(next);
      }
    },
  };
}
