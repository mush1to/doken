import type { PermissionStatus } from 'react-native-permissions';
import { useCallback, useState } from 'react';
import { requestHourlyNotificationPermission } from './hourlyNotifications';
import {
  getNotificationPermissionStatus,
  openNotificationSettings,
} from '../../shared/permissions';
import { useRefreshOnActive } from '../../shared/hooks/useRefreshOnActive';

type NotificationPermissionState = {
  status: PermissionStatus | null;
  refresh: () => Promise<void>;
  request: () => Promise<PermissionStatus>;
};

export function useNotificationPermission(): NotificationPermissionState {
  const [status, setStatus] = useState<PermissionStatus | null>(null);

  const refresh = useCallback(async () => {
    try {
      setStatus(await getNotificationPermissionStatus());
    } catch {
      setStatus('unavailable');
    }
  }, []);

  useRefreshOnActive(refresh);

  const request = useCallback(async (): Promise<PermissionStatus> => {
    if (status === 'blocked') {
      await openNotificationSettings();

      return status;
    }

    const result = await requestHourlyNotificationPermission();

    setStatus(result.status);

    return result.status;
  }, [status]);

  return {
    status,
    refresh,
    request,
  };
}
