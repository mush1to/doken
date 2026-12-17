import { useEffect } from 'react';
import { prepareExportOnLaunch } from './exportStartup';

export function useExportStartup(): void {
  useEffect(() => {
    void prepareExportOnLaunch().catch(() => undefined);
  }, []);
}
