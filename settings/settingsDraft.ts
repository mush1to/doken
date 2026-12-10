import {
  clampTextOverlayNumber,
  normalizeQuietHour,
  TEXT_OVERLAY_NUMBER_LIMITS,
  type AppSettings,
  type NotificationSettings,
  type TextOverlayFont,
  type TextOverlayNumberField,
} from '../types/settings';

export type {
  NotificationSettingsInput,
  TextOverlayNumberField,
  TextOverlaySettingsInput,
} from '../types/settings';
export {
  NOTIFICATION_HOUR_COUNT,
  TEXT_OVERLAY_NUMBER_LIMITS,
  clampTextOverlayNumber,
  isQuietHourInRange,
  isTextOverlayFont,
  isTextOverlayNumberInRange,
  normalizeNotificationSettings,
  normalizeQuietHour,
  normalizeTextOverlaySettings,
  resolveQuietHour,
  resolveTextOverlayNumber,
} from '../types/settings';

export type TextOverlayFontTarget = 'time' | 'comment';
export type QuietHourField = 'quietHoursStartHour' | 'quietHoursEndHour';
export type SettingsStepperField = TextOverlayNumberField | QuietHourField;
export type StepDirection = 1 | -1;

export function stepTextOverlayNumber(
  field: TextOverlayNumberField,
  value: number,
  direction: StepDirection,
): number {
  const { step } = TEXT_OVERLAY_NUMBER_LIMITS[field];

  return clampTextOverlayNumber(field, value + step * direction);
}

export function stepQuietHour(hour: number, direction: StepDirection): number {
  return normalizeQuietHour(hour + direction);
}

export function formatQuietHour(hour: number): string {
  return `${String(normalizeQuietHour(hour)).padStart(2, '0')}:00`;
}

export function withTextOverlayFont(
  settings: AppSettings,
  target: TextOverlayFontTarget,
  font: TextOverlayFont,
): AppSettings {
  return {
    ...settings,
    textOverlay: {
      ...settings.textOverlay,
      ...(target === 'time' ? { timeFont: font } : { commentFont: font }),
    },
  };
}

export function withTextOverlayNumber(
  settings: AppSettings,
  field: TextOverlayNumberField,
  value: number,
): AppSettings {
  return {
    ...settings,
    textOverlay: {
      ...settings.textOverlay,
      [field]: clampTextOverlayNumber(field, value),
    },
  };
}

export function withNotificationSettings(
  settings: AppSettings,
  notifications: NotificationSettings,
): AppSettings {
  return {
    ...settings,
    notifications: { ...notifications },
  };
}

export function withHourlyEnabled(settings: AppSettings, enabled: boolean): AppSettings {
  return {
    ...settings,
    notifications: { ...settings.notifications, hourlyEnabled: enabled },
  };
}

export function withQuietHoursEnabled(settings: AppSettings, enabled: boolean): AppSettings {
  return {
    ...settings,
    notifications: { ...settings.notifications, quietHoursEnabled: enabled },
  };
}

export function withQuietHour(
  settings: AppSettings,
  field: QuietHourField,
  hour: number,
): AppSettings {
  return {
    ...settings,
    notifications: {
      ...settings.notifications,
      [field]: normalizeQuietHour(hour),
    },
  };
}

export function stepAppSettingsField(
  settings: AppSettings,
  field: SettingsStepperField,
  direction: StepDirection,
): AppSettings {
  switch (field) {
    case 'timeFontSize':
    case 'commentFontSize':
    case 'textGap':
      return withTextOverlayNumber(
        settings,
        field,
        stepTextOverlayNumber(field, settings.textOverlay[field], direction),
      );
    case 'quietHoursStartHour':
    case 'quietHoursEndHour':
      return withQuietHour(
        settings,
        field,
        stepQuietHour(settings.notifications[field], direction),
      );
  }
}

export function areAppSettingsEqual(left: AppSettings, right: AppSettings): boolean {
  return (
    left.textOverlay.timeFont === right.textOverlay.timeFont &&
    left.textOverlay.timeFontSize === right.textOverlay.timeFontSize &&
    left.textOverlay.commentFont === right.textOverlay.commentFont &&
    left.textOverlay.commentFontSize === right.textOverlay.commentFontSize &&
    left.textOverlay.textGap === right.textOverlay.textGap &&
    left.notifications.hourlyEnabled === right.notifications.hourlyEnabled &&
    left.notifications.quietHoursEnabled === right.notifications.quietHoursEnabled &&
    left.notifications.quietHoursStartHour === right.notifications.quietHoursStartHour &&
    left.notifications.quietHoursEndHour === right.notifications.quietHoursEndHour
  );
}

export function canSaveAppSettings(saved: AppSettings, draft: AppSettings): boolean {
  return !areAppSettingsEqual(saved, draft);
}
