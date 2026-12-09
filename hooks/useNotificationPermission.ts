import { AppState } from 'react-native';
import type { PermissionStatus } from 'react-native-permissions';
import { useCallback, useEffect, useState } from 'react';
import {
  isNotificationPermissionDenied,
  requestHourlyNotificationPermission,
} from '../notifications/hourlyNotifications';
import { getNotificationPermissionStatus, openNotificationSettings } from '../permissions';

export type NotificationPermissionState = {
  status: PermissionStatus | null;
  denied: boolean;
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
    denied: status !== null && isNotificationPermissionDenied(status),
    refresh,
    request,
  };
}
