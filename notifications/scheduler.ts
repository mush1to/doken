import type { AppStateStatus } from 'react-native';
import { hasLocalDateChanged } from './hourlySchedule';

export const DATE_CHANGE_CHECK_INTERVAL_MS = 60_000;

type IntervalHandle = ReturnType<typeof setInterval>;

export type NotificationScheduleControllerDeps = {
  now: () => Date;
  sync: (now: Date) => unknown;
  subscribeAppState: (
    listener: (state: AppStateStatus) => void,
  ) => { remove: () => void };
  setInterval: (callback: () => void, ms: number) => IntervalHandle;
  clearInterval: (handle: IntervalHandle) => void;
  intervalMs?: number;
};

export type NotificationScheduleController = {
  start: () => void;
  stop: () => void;
};

export type NotificationSyncQueue<T> = {
  request: (now: Date) => Promise<T>;
};

export function createNotificationSyncQueue<T>(
  sync: (now: Date) => Promise<T>,
): NotificationSyncQueue<T> {
  let active: Promise<T> | undefined;
  let pending: Date | undefined;

  const drain = async (): Promise<T> => {
    let result: T | undefined;
    let failure: unknown;
    let failed = false;

    while (pending !== undefined) {
      const target = pending;
      pending = undefined;

      try {
        result = await sync(target);
        failed = false;
      } catch (error) {
        failed = true;
        failure = error;
      }
    }

    active = undefined;

    if (failed) {
      throw failure;
    }

    return result as T;
  };

  return {
    request(now: Date) {
      pending = now;
      active ??= drain();

      return active;
    },
  };
}

export function createNotificationScheduleController(
  deps: NotificationScheduleControllerDeps,
): NotificationScheduleController {
  let lastDate = deps.now();
  let subscription: { remove: () => void } | undefined;
  let handle: IntervalHandle | undefined;

  const sync = () => {
    void deps.sync(deps.now());
  };

  const checkDateChange = () => {
    const current = deps.now();

    if (!hasLocalDateChanged(lastDate, current)) {
      return;
    }

    lastDate = current;
    sync();
  };

  return {
    start() {
      sync();
      subscription = deps.subscribeAppState((state) => {
        if (state !== 'active') {
          return;
        }

        lastDate = deps.now();
        sync();
      });
      handle = deps.setInterval(
        checkDateChange,
        deps.intervalMs ?? DATE_CHANGE_CHECK_INTERVAL_MS,
      );
    },
    stop() {
      subscription?.remove();
      subscription = undefined;

      if (handle !== undefined) {
        deps.clearInterval(handle);
        handle = undefined;
      }
    },
  };
}
