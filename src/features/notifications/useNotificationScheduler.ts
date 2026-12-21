import { useEffect } from 'react';
import { AppState } from 'react-native';
import { requestHourlyNotificationSync } from './hourlyNotifications';
import { createNotificationScheduleController } from './scheduler';

export function useNotificationScheduler(): void {
  useEffect(() => {
    const controller = createNotificationScheduleController({
      now: () => new Date(),
      sync: (now) => requestHourlyNotificationSync(now),
      subscribeAppState: (listener) => AppState.addEventListener('change', listener),
      setInterval: (callback, ms) => setInterval(callback, ms),
      clearInterval: (handle) => clearInterval(handle),
    });

    controller.start();

    return () => controller.stop();
  }, []);
}
