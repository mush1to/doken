import {
  TEXT_OVERLAY_FONT_KEYS,
  type AppSettings,
  type NotificationSettings,
  type TextOverlayFont,
  type TextOverlaySettings,
} from '../types/settings';

export type TextOverlayFontTarget = 'time' | 'comment';
export type TextOverlayNumberField = 'timeFontSize' | 'commentFontSize' | 'textGap';
export type QuietHourField = 'quietHoursStartHour' | 'quietHoursEndHour';
export type SettingsStepperField = TextOverlayNumberField | QuietHourField;
export type StepDirection = 1 | -1;

export type TextOverlaySettingsInput = {
  timeFont: string | undefined;
  timeFontSize: number | undefined;
  commentFont: string | undefined;
  commentFontSize: number | undefined;
  textGap: number | undefined;
};

export type NotificationSettingsInput = {
  hourlyEnabled: boolean | undefined;
  quietHoursEnabled: boolean | undefined;
  quietHoursStartHour: number | undefined;
  quietHoursEndHour: number | undefined;
};

type NumberLimit = {
  min: number;
  max: number;
  step: number;
};

export const NOTIFICATION_HOUR_COUNT = 24;

export const TEXT_OVERLAY_NUMBER_LIMITS: Record<TextOverlayNumberField, NumberLimit> = {
  timeFontSize: { min: 8, max: 128, step: 4 },
  commentFontSize: { min: 8, max: 128, step: 4 },
  textGap: { min: 0, max: 120, step: 4 },
};

export function isTextOverlayFont(value: string | undefined): value is TextOverlayFont {
  return TEXT_OVERLAY_FONT_KEYS.some((key) => key === value);
}

export function clampTextOverlayNumber(field: TextOverlayNumberField, value: number): number {
  const { min, max } = TEXT_OVERLAY_NUMBER_LIMITS[field];

  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.min(max, Math.max(min, Math.round(value)));
}

export function isTextOverlayNumberInRange(field: TextOverlayNumberField, value: number): boolean {
  const { min, max } = TEXT_OVERLAY_NUMBER_LIMITS[field];

  return Number.isFinite(value) && value >= min && value <= max;
}

export function resolveTextOverlayNumber(
  field: TextOverlayNumberField,
  value: number | undefined,
  fallback: number,
): number {
  if (value === undefined || !isTextOverlayNumberInRange(field, value)) {
    return fallback;
  }

  return value;
}

export function normalizeTextOverlaySettings(
  settings: TextOverlaySettingsInput,
  fallback: TextOverlaySettings,
): TextOverlaySettings {
  return {
    timeFont: isTextOverlayFont(settings.timeFont) ? settings.timeFont : fallback.timeFont,
    timeFontSize: resolveTextOverlayNumber(
      'timeFontSize',
      settings.timeFontSize,
      fallback.timeFontSize,
    ),
    commentFont: isTextOverlayFont(settings.commentFont)
      ? settings.commentFont
      : fallback.commentFont,
    commentFontSize: resolveTextOverlayNumber(
      'commentFontSize',
      settings.commentFontSize,
      fallback.commentFontSize,
    ),
    textGap: resolveTextOverlayNumber('textGap', settings.textGap, fallback.textGap),
  };
}

export function stepTextOverlayNumber(
  field: TextOverlayNumberField,
  value: number,
  direction: StepDirection,
): number {
  const { step } = TEXT_OVERLAY_NUMBER_LIMITS[field];

  return clampTextOverlayNumber(field, value + step * direction);
}

export function normalizeQuietHour(hour: number): number {
  if (!Number.isFinite(hour)) {
    return 0;
  }

  const wrapped = Math.round(hour) % NOTIFICATION_HOUR_COUNT;

  return wrapped < 0 ? wrapped + NOTIFICATION_HOUR_COUNT : wrapped;
}

export function isQuietHourInRange(hour: number): boolean {
  return Number.isInteger(hour) && hour >= 0 && hour < NOTIFICATION_HOUR_COUNT;
}

export function resolveQuietHour(hour: number | undefined, fallback: number): number {
  return hour !== undefined && isQuietHourInRange(hour) ? hour : fallback;
}

export function normalizeNotificationSettings(
  settings: NotificationSettingsInput,
  fallback: NotificationSettings,
): NotificationSettings {
  return {
    hourlyEnabled:
      typeof settings.hourlyEnabled === 'boolean'
        ? settings.hourlyEnabled
        : fallback.hourlyEnabled,
    quietHoursEnabled:
      typeof settings.quietHoursEnabled === 'boolean'
        ? settings.quietHoursEnabled
        : fallback.quietHoursEnabled,
    quietHoursStartHour: resolveQuietHour(
      settings.quietHoursStartHour,
      fallback.quietHoursStartHour,
    ),
    quietHoursEndHour: resolveQuietHour(settings.quietHoursEndHour, fallback.quietHoursEndHour),
  };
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
