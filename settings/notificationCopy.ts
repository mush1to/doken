import type { PermissionStatus } from 'react-native-permissions';
import {
  HOURLY_SCHEDULE_GRANTED_NOTICE,
  HOURLY_SCHEDULE_UNGRANTED_NOTICE,
} from '../notifications/hourlySchedule';

type NotificationPermissionDisplay = 'granted' | 'denied' | 'blocked' | 'unknown';

export function resolveNotificationPermissionDisplay(
  status: PermissionStatus | null,
): NotificationPermissionDisplay {
  if (status === 'granted' || status === 'limited') {
    return 'granted';
  }

  if (status === 'blocked') {
    return 'blocked';
  }

  if (status === 'denied') {
    return 'denied';
  }

  return 'unknown';
}

type NotificationPermissionPrompt = {
  actionLabel: string;
  message: string;
};

export function notificationPermissionPrompt(
  display: NotificationPermissionDisplay,
): NotificationPermissionPrompt | null {
  if (display === 'granted') {
    return null;
  }

  if (display === 'blocked') {
    return {
      actionLabel: '端末の設定を開く',
      message: '端末の設定で通知を許可すると、毎時00分の予約が始まります。',
    };
  }

  return {
    actionLabel: '通知を許可する',
    message: '通知を許可すると、毎時00分の予約が始まります。',
  };
}

export function notificationToggleAccessibilityLabel(label: string, denied: boolean): string {
  return denied ? `${label}（通知が許可されていません）` : label;
}

export function notificationSaveMessage(display: NotificationPermissionDisplay): string {
  const schedule =
    display === 'granted' ? HOURLY_SCHEDULE_GRANTED_NOTICE : HOURLY_SCHEDULE_UNGRANTED_NOTICE;

  return `文字設定は次の撮影から反映されます。${schedule}おやすみ時間の開始と終了は境目の時刻も含みます。`;
}
