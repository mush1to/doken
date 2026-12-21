import { useEffect } from 'react';
import { AppState } from 'react-native';
import { getExportRunner } from './exportRunnerInstance';

export function useExportAppState(): void {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        return;
      }

      getExportRunner().restore();
    });

    return () => subscription.remove();
  }, []);
}
