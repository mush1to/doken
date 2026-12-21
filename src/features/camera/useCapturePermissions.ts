import { useCallback, useState } from 'react';
import {
  getCapturePermissionStatuses,
  requestCapturePermissionStatuses,
  type CapturePermissionStatuses,
} from '../../shared/permissions';
import { useRefreshOnActive } from '../../shared/hooks/useRefreshOnActive';

type CapturePermissionState = CapturePermissionStatuses;

async function readPermissionState(): Promise<CapturePermissionState> {
  return getCapturePermissionStatuses();
}

export function useCapturePermissions() {
  const [permissions, setPermissions] = useState<CapturePermissionState | null>(null);
  const [requesting, setRequesting] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setPermissions(await readPermissionState());
    } catch {
      setPermissions({ camera: 'unavailable', microphone: 'unavailable' });
    }
  }, []);

  useRefreshOnActive(refresh);

  const request = useCallback(async () => {
    setRequesting(true);

    try {
      setPermissions(await requestCapturePermissionStatuses());
    } catch {
      setPermissions({ camera: 'unavailable', microphone: 'unavailable' });
    } finally {
      setRequesting(false);
    }
  }, []);

  return { permissions, requesting, request };
}
