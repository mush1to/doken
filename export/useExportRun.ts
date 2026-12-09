import type { ExportRunState } from './exportRunState';

import { useEffect, useState } from 'react';
import { cleanupExportLeftovers } from './exportCleanup';
import { getExportJournal, saveLastFailureReason } from './exportJournalStorage';
import { createExportRunner, type ExportRunner } from './exportRunner';
import { exportRuntime } from './exportRuntime';

let runner: ExportRunner | undefined;

export function getExportRunner(): ExportRunner {
  runner ??= createExportRunner({
    start: exportRuntime.start,
    cancel: exportRuntime.cancel,
    subscribe: exportRuntime.subscribe,
    journal: getExportJournal(),
    recordFailure: saveLastFailureReason,
    cleanup: () => {
      void cleanupExportLeftovers().catch(() => undefined);
    },
    now: () => Date.now(),
  });

  return runner;
}

export function useExportRun(): ExportRunState {
  const [state, setState] = useState<ExportRunState>(() => getExportRunner().read());

  useEffect(() => {
    const active = getExportRunner();

    setState(active.read());

    return active.subscribe(setState);
  }, []);

  return state;
}
