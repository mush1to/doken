import { cleanupExportLeftovers, cleanupExportsOnLaunch } from './exportCleanup';
import { getExportRunner } from './exportRunnerInstance';

let prepared: Promise<void> | undefined;

async function runStartup(): Promise<void> {
  const restored = getExportRunner().restore();

  if (restored.phase !== 'idle') {
    return;
  }

  await cleanupExportsOnLaunch().catch(() => undefined);
}

export function prepareExportOnLaunch(): Promise<void> {
  prepared ??= runStartup().catch(() => undefined);

  return prepared;
}

export async function cleanupWhenIdle(): Promise<void> {
  if (getExportRunner().read().phase !== 'idle') {
    return;
  }

  await cleanupExportLeftovers().catch(() => undefined);
}
