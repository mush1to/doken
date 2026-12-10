import { useEffect } from 'react';
import { AppState } from 'react-native';

export function useRefreshOnActive(refresh: () => Promise<void>): void {
  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refresh();
      }
    });

    return () => subscription.remove();
  }, [refresh]);
}
