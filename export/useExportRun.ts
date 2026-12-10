import type { ExportRunState } from './exportRunState';

import { useEffect, useState } from 'react';
import { getExportRunner } from './exportRunnerInstance';

export function useExportRun(): ExportRunState {
  const [state, setState] = useState<ExportRunState>(() => getExportRunner().read());

  useEffect(() => {
    const active = getExportRunner();

    setState(active.read());

    return active.subscribe(setState);
  }, []);

  return state;
}
