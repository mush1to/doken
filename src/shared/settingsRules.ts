import {
  TEXT_OVERLAY_FONT_KEYS,
  type ExportSettings,
  type NotificationSettings,
  type TextOverlayFont,
  type TextOverlaySettings,
} from './types/settings';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from './theme/fonts';

export type TextOverlayNumberField = 'timeFontSize' | 'commentFontSize' | 'textGap';
export type QuietHourField = 'quietHoursStartHour' | 'quietHoursEndHour';

type TextOverlaySettingsInput = {
  timeFont: string | undefined;
  timeFontSize: number | undefined;
  commentFont: string | undefined;
  commentFontSize: number | undefined;
  textGap: number | undefined;
};

type NotificationSettingsInput = {
  hourlyEnabled: boolean | undefined;
  quietHoursEnabled: boolean | undefined;
  quietHoursStartHour: number | undefined;
  quietHoursEndHour: number | undefined;
};

type ExportSettingsInput = {
  simpleTime: boolean | undefined;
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

const TEXT_OVERLAY_FONT_LABELS: Record<TextOverlayFont, string> = {
  'rounded-mgenplus-1p-heavy': 'rounded mgenplus heavy',
  'rounded-mgenplus-1p-regular': 'rounded mgenplus regular',
  [FORM_UDP_GOTHIC_BOLD]: 'FORM UDPGothic Bold',
  [FORM_UDP_GOTHIC_REGULAR]: 'FORM UDPGothic Regular',
};

export const TEXT_OVERLAY_FONT_OPTIONS: readonly {
  key: TextOverlayFont;
  label: string;
}[] = TEXT_OVERLAY_FONT_KEYS.map((key) => ({ key, label: TEXT_OVERLAY_FONT_LABELS[key] }));

export const DEFAULT_TEXT_OVERLAY_SETTINGS: TextOverlaySettings = {
  timeFont: 'rounded-mgenplus-1p-heavy',
  timeFontSize: 96,
  commentFont: FORM_UDP_GOTHIC_REGULAR,
  commentFontSize: 48,
  textGap: 0,
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  hourlyEnabled: false,
  quietHoursEnabled: false,
  quietHoursStartHour: 22,
  quietHoursEndHour: 7,
};

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  simpleTime: false,
};

function isTextOverlayFont(value: string | undefined): value is TextOverlayFont {
  return TEXT_OVERLAY_FONT_KEYS.some((key) => key === value);
}

export function clampTextOverlayNumber(field: TextOverlayNumberField, value: number): number {
  const { min, max } = TEXT_OVERLAY_NUMBER_LIMITS[field];

  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.min(max, Math.max(min, Math.round(value)));
}

function isTextOverlayNumberInRange(field: TextOverlayNumberField, value: number): boolean {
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

export function normalizeQuietHour(hour: number): number {
  if (!Number.isFinite(hour)) {
    return 0;
  }

  const wrapped = Math.round(hour) % NOTIFICATION_HOUR_COUNT;

  return wrapped < 0 ? wrapped + NOTIFICATION_HOUR_COUNT : wrapped;
}

function isQuietHourInRange(hour: number): boolean {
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
      typeof settings.hourlyEnabled === 'boolean' ? settings.hourlyEnabled : fallback.hourlyEnabled,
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

export function normalizeExportSettings(
  settings: ExportSettingsInput,
  fallback: ExportSettings,
): ExportSettings {
  return {
    simpleTime:
      typeof settings.simpleTime === 'boolean' ? settings.simpleTime : fallback.simpleTime,
  };
}
