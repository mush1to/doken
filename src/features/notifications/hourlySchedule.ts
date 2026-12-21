import { NOTIFICATION_HOUR_COUNT } from '../../shared/settingsRules';
import { getLocalDateKey } from '../../shared/db/dates';
import type { NotificationSettings } from '../../shared/types/settings';
import { isQuietHour } from './quietHours';

const HOURLY_NOTIFICATION_LIMIT = NOTIFICATION_HOUR_COUNT;
const HOURLY_NOTIFICATION_ID_PREFIX = 'doken.hourly';
export const HOURLY_NOTIFICATION_CHANNEL_ID = 'doken.hourly';
const HOURLY_NOTIFICATION_TITLE = 'doken';
const HOURLY_NOTIFICATION_BODY = '撮影の時間です';
export const HOURLY_SCHEDULE_GRANTED_NOTICE = `通知は毎時00分に予約し、${HOURLY_NOTIFICATION_LIMIT}件先まで登録します。`;
export const HOURLY_SCHEDULE_UNGRANTED_NOTICE = `通知を許可すると、毎時00分に予約し、${HOURLY_NOTIFICATION_LIMIT}件先まで登録します。`;

export type HourlyNotification = {
  id: string;
  timestamp: number;
  title: string;
  body: string;
};

function localDateKey(date: Date): string {
  return getLocalDateKey(date, false);
}

export function hasLocalDateChanged(previous: Date, current: Date): boolean {
  return localDateKey(previous) !== localDateKey(current);
}

export function buildHourlySchedule(
  settings: NotificationSettings,
  now: Date,
): HourlyNotification[] {
  if (!settings.hourlyEnabled) {
    return [];
  }

  const firstHour = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    now.getHours() + 1,
    0,
    0,
    0,
  );
  const schedule: HourlyNotification[] = [];

  for (let offset = 0; offset < HOURLY_NOTIFICATION_LIMIT; offset += 1) {
    const trigger = new Date(
      firstHour.getFullYear(),
      firstHour.getMonth(),
      firstHour.getDate(),
      firstHour.getHours() + offset,
      0,
      0,
      0,
    );
    const hour = trigger.getHours();

    if (isQuietHour(hour, settings)) {
      continue;
    }

    schedule.push({
      id: `${HOURLY_NOTIFICATION_ID_PREFIX}.${trigger.getTime()}`,
      timestamp: trigger.getTime(),
      title: HOURLY_NOTIFICATION_TITLE,
      body: HOURLY_NOTIFICATION_BODY,
    });
  }

  return schedule;
}
