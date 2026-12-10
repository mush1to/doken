import { cleanupExportLeftovers } from './exportCleanup';
import { getExportRunner } from './exportRunnerInstance';

export type ExportStartupResult = {
  interrupted: boolean;
  removed: string[];
};

let prepared: Promise<ExportStartupResult> | undefined;

async function runStartup(): Promise<ExportStartupResult> {
  const restored = getExportRunner().restore();

  if (restored.phase !== 'idle') {
    return { interrupted: restored.phase === 'interrupted', removed: [] };
  }

  const leftovers = await cleanupExportLeftovers().catch(() => ({ removed: [], failures: [] }));

  return { interrupted: false, removed: leftovers.removed };
}

export function prepareExportOnLaunch(): Promise<ExportStartupResult> {
  prepared ??= runStartup().catch(() => ({ interrupted: false, removed: [] }));

  return prepared;
}

export async function cleanupWhenIdle(): Promise<void> {
  if (getExportRunner().read().phase !== 'idle') {
    return;
  }

  await cleanupExportLeftovers().catch(() => ({ removed: [], failures: [] }));
}
