import type { NavigationContainerRefWithCurrent } from '@react-navigation/native';
import type { RootStackParamList } from '../../shared/types/navigation';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { getPreviewDraft } from '../../shared/storage/previewDraftInstance';

type NavigationRef = NavigationContainerRefWithCurrent<RootStackParamList>;

function canOpenPreview(navigationRef: NavigationRef): boolean {
  return (
    navigationRef.isReady() &&
    !navigationRef.getRootState()?.routes.some((route) => route.name === 'Preview')
  );
}

export function usePreviewRestore(navigationRef: NavigationRef): () => void {
  const restorePreview = useCallback(async () => {
    if (!canOpenPreview(navigationRef)) {
      return;
    }

    const params = await getPreviewDraft().restore();

    if (params !== null && canOpenPreview(navigationRef)) {
      navigationRef.navigate('Preview', params);
    }
  }, [navigationRef]);

  const requestRestore = useCallback(() => {
    void restorePreview().catch(() => undefined);
  }, [restorePreview]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        requestRestore();
      }
    });

    return () => subscription.remove();
  }, [requestRestore]);

  return requestRestore;
}
