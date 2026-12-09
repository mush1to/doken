import notifee, {
  AndroidImportance,
  TriggerType,
  type TimestampTrigger,
} from 'react-native-notify-kit';
import { Platform } from 'react-native';
import type { PermissionStatus } from 'react-native-permissions';
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
} from '../permissions';
import { getNotificationSettings, setNotificationSettings } from '../storage/settings';
import type { NotificationSettings } from '../types/settings';
import {
  buildHourlySchedule,
  HOURLY_NOTIFICATION_CHANNEL_ID,
  type HourlyNotification,
} from './hourlySchedule';
import { createNotificationSyncQueue, type NotificationSyncQueue } from './scheduler';
import { emitNotificationSettingsChange } from './settingsSignal';

export function isNotificationPermissionDenied(status: PermissionStatus): boolean {
  return status === 'denied' || status === 'blocked' || status === 'unavailable';
}

export function disabledNotificationSettings(
  settings: NotificationSettings,
): NotificationSettings {
  return {
    ...settings,
    hourlyEnabled: false,
    quietHoursEnabled: false,
  };
}

export async function disableNotificationSettings(): Promise<NotificationSettings> {
  const next = disabledNotificationSettings(getNotificationSettings());

  setNotificationSettings(next);
  emitNotificationSettingsChange(next);

  return next;
}

export async function cancelHourlyNotifications(): Promise<void> {
  await notifee.cancelTriggerNotifications();
}

function buildTrigger(notification: HourlyNotification): TimestampTrigger {
  return { type: TriggerType.TIMESTAMP, timestamp: notification.timestamp };
}

export async function scheduleHourlyNotifications(
  schedule: HourlyNotification[],
): Promise<void> {
  if (schedule.length === 0) {
    return;
  }

  if (Platform.OS === 'android') {
    await notifee.createChannel({
      id: HOURLY_NOTIFICATION_CHANNEL_ID,
      name: '毎時通知',
      importance: AndroidImportance.HIGH,
    });
  }

  for (const item of schedule) {
    await notifee.createTriggerNotification(
      {
        id: item.id,
        title: item.title,
        body: item.body,
        android: { channelId: HOURLY_NOTIFICATION_CHANNEL_ID },
      },
      buildTrigger(item),
    );
  }
}

export type HourlyNotificationSync = {
  status: PermissionStatus;
  scheduled: number;
  settingsDisabled: boolean;
};

export async function syncHourlyNotifications(
  now: Date = new Date(),
): Promise<HourlyNotificationSync> {
  const status = await getNotificationPermissionStatus();

  await cancelHourlyNotifications();

  if (isNotificationPermissionDenied(status)) {
    await disableNotificationSettings();

    return { status, scheduled: 0, settingsDisabled: true };
  }

  const schedule = buildHourlySchedule(getNotificationSettings(), now);

  await scheduleHourlyNotifications(schedule);

  return { status, scheduled: schedule.length, settingsDisabled: false };
}

let requestedSync: NotificationSyncQueue<HourlyNotificationSync> | undefined;

function hourlyNotificationSyncQueue(): NotificationSyncQueue<HourlyNotificationSync> {
  requestedSync ??= createNotificationSyncQueue((now) => syncHourlyNotifications(now));

  return requestedSync;
}

export function requestHourlyNotificationSync(
  now: Date = new Date(),
): Promise<HourlyNotificationSync> {
  return hourlyNotificationSyncQueue().request(now);
}

export async function requestHourlyNotificationPermission(
  now: Date = new Date(),
): Promise<HourlyNotificationSync> {
  await requestNotificationPermission();

  return requestHourlyNotificationSync(now);
}
