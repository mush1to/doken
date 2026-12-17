import { cleanupExportLeftovers } from './exportCleanup';
import { getExportJournal } from './exportJournalStorage';
import { createExportRunner, type ExportRunner } from './exportRunner';
import { exportRuntime } from './exportRuntime';
import { prepareExportOnLaunch } from './exportStartup';

let runner: ExportRunner | undefined;

export function getExportRunner(): ExportRunner {
  runner ??= createExportRunner({
    start: async (request, jobId, onNativeSubmit) => {
      await prepareExportOnLaunch();

      return exportRuntime.start(request, jobId, onNativeSubmit);
    },
    cancel: exportRuntime.cancel,
    subscribe: exportRuntime.subscribe,
    journal: getExportJournal(),
    cleanup: () => {
      void cleanupExportLeftovers().catch(() => undefined);
    },
    now: () => Date.now(),
  });

  return runner;
}
