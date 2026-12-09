import type { ExportRequest } from './exportTypes';
import type { ExportOutcome, ExportProgress } from './exportService';
import type { ExportJournal } from './exportJournal';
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

export type ExportRunnerDeps = {
  start: (request: ExportRequest) => Promise<ExportOutcome>;
  cancel: (jobId: string) => void;
  subscribe: (handler: (progress: ExportProgress) => void) => { remove: () => void };
  journal: ExportJournal;
  cleanup: () => void;
  now: () => number;
};

export type ExportRunner = {
  read: () => ExportRunState;
  subscribe: (listener: (state: ExportRunState) => void) => () => void;
  restore: () => ExportRunState;
  begin: (request: ExportRequest) => void;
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
  adoptedJobId: string | null;
};

export function createExportRunner(deps: ExportRunnerDeps): ExportRunner {
  const listeners = new Set<(state: ExportRunState) => void>();
  const inner: MutableRunner = {
    state: idleRun(),
    progressSubscription: null,
    pendingCancel: false,
    adoptedJobId: null,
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
        version: 1,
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

  const adoptJobId = (jobId: string) => {
    inner.adoptedJobId = jobId;

    const current = inner.state;

    if ((current.phase === 'running' || current.phase === 'cancelling') && current.jobId !== jobId) {
      apply({ ...current, jobId });
    }
  };

  const finish = (outcome: ExportOutcome) => {
    if (outcome.jobId.length > 0) {
      inner.adoptedJobId = outcome.jobId;
    }

    inner.pendingCancel = false;
    detachProgress();
    apply(finishRun(inner.state, outcome, deps.now()));
    deps.cleanup();
  };

  const handleProgress = (progress: ExportProgress) => {
    const current = inner.state;

    if (!isRunActive(current)) {
      return;
    }

    if (progress.jobId.length > 0 && inner.adoptedJobId === null) {
      adoptJobId(progress.jobId);
    }

    const jobId = inner.adoptedJobId;

    if (jobId === null || (progress.jobId.length > 0 && progress.jobId !== jobId)) {
      return;
    }

    const next = applyRunProgress(inner.state, jobId, {
      percent: progress.percent,
      clipIndex: progress.clipIndex,
      clipCount: progress.clipCount,
    });

    if (next !== inner.state) {
      apply(next);
    }

    if (inner.pendingCancel && inner.adoptedJobId !== null) {
      inner.pendingCancel = false;
      deps.cancel(inner.adoptedJobId);
    }
  };

  const start = (request: ExportRequest) => {
    detachProgress();
    inner.pendingCancel = false;
    inner.adoptedJobId = null;
    inner.progressSubscription = deps.subscribe(handleProgress);
    apply(beginRun(request, '', deps.now()));

    let pending: Promise<ExportOutcome>;

    try {
      pending = deps.start(request);
    } catch (error) {
      detachProgress();
      apply(failRun(inner.state, readExportStartFailure(error), deps.now()));

      return;
    }

    void pending.then(
      (outcome) => {
        finish(outcome);
      },
      (error: unknown) => {
        detachProgress();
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
      start(request);
    },

    cancel() {
      const current = inner.state;

      if (current.phase === 'cancelling') {
        if (inner.adoptedJobId === null) {
          inner.pendingCancel = true;

          return;
        }

        deps.cancel(inner.adoptedJobId);

        return;
      }

      if (current.phase !== 'running') {
        return;
      }

      setState(markRunCancelling(current));

      if (inner.adoptedJobId === null) {
        inner.pendingCancel = true;

        return;
      }

      deps.cancel(inner.adoptedJobId);
    },

    retry() {
      const request = retryRequest(inner.state);

      if (request === null) {
        return;
      }

      start(request);
    },

    reset() {
      detachProgress();
      inner.pendingCancel = false;
      inner.adoptedJobId = null;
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
