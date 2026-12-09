import { createMMKV, type MMKV } from 'react-native-mmkv';
import {
  normalizeNotificationSettings,
  normalizeTextOverlaySettings,
  type NotificationSettingsInput,
  type TextOverlaySettingsInput,
} from '../settings/settingsDraft';
import {
  TEXT_OVERLAY_FONT_KEYS,
  type AppSettings,
  type NotificationSettings,
  type TextOverlayFont,
  type TextOverlaySettings,
} from '../types/settings';

export { isTextOverlayFont } from '../settings/settingsDraft';

const SETTINGS_STORAGE_ID = 'doken.settings';

const TEXT_OVERLAY_SETTING_KEYS = {
  timeFont: 'textOverlay.timeFont',
  timeFontSize: 'textOverlay.timeFontSize',
  commentFont: 'textOverlay.commentFont',
  commentFontSize: 'textOverlay.commentFontSize',
  textGap: 'textOverlay.textGap',
} as const;

const NOTIFICATION_SETTING_KEYS = {
  hourlyEnabled: 'notification.hourlyEnabled',
  quietHoursEnabled: 'notification.quietHoursEnabled',
  quietHoursStartHour: 'notification.quietHoursStartHour',
  quietHoursEndHour: 'notification.quietHoursEndHour',
} as const;

let settingsStorage: MMKV | undefined;

export function getSettingsStorage(): MMKV {
  settingsStorage ??= createMMKV({ id: SETTINGS_STORAGE_ID });

  return settingsStorage;
}

export function getStringSetting(key: string): string | undefined {
  return getSettingsStorage().getString(key);
}

export function setStringSetting(key: string, value: string): void {
  getSettingsStorage().set(key, value);
}

export function getBooleanSetting(key: string): boolean | undefined {
  return getSettingsStorage().getBoolean(key);
}

export function setBooleanSetting(key: string, value: boolean): void {
  getSettingsStorage().set(key, value);
}

export function getNumberSetting(key: string): number | undefined {
  return getSettingsStorage().getNumber(key);
}

export function setNumberSetting(key: string, value: number): void {
  getSettingsStorage().set(key, value);
}

const TEXT_OVERLAY_FONT_LABELS: Record<TextOverlayFont, string> = {
  'rounded-mgenplus-1p-heavy': 'rounded mgenplus heavy',
  'rounded-mgenplus-1p-regular': 'rounded mgenplus regular',
  'FORMUDPGothic-Bold': 'FORM UDPGothic Bold',
  'FORMUDPGothic-Regular': 'FORM UDPGothic Regular',
};

export const TEXT_OVERLAY_FONT_OPTIONS: readonly {
  key: TextOverlayFont;
  label: string;
}[] = TEXT_OVERLAY_FONT_KEYS.map((key) => ({ key, label: TEXT_OVERLAY_FONT_LABELS[key] }));

export const DEFAULT_TEXT_OVERLAY_SETTINGS: TextOverlaySettings = {
  timeFont: 'rounded-mgenplus-1p-heavy',
  timeFontSize: 48,
  commentFont: 'FORMUDPGothic-Regular',
  commentFontSize: 24,
  textGap: 0,
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  hourlyEnabled: false,
  quietHoursEnabled: false,
  quietHoursStartHour: 22,
  quietHoursEndHour: 7,
};

function readTextOverlaySettingsInput(): TextOverlaySettingsInput {
  return {
    timeFont: getStringSetting(TEXT_OVERLAY_SETTING_KEYS.timeFont),
    timeFontSize: getNumberSetting(TEXT_OVERLAY_SETTING_KEYS.timeFontSize),
    commentFont: getStringSetting(TEXT_OVERLAY_SETTING_KEYS.commentFont),
    commentFontSize: getNumberSetting(TEXT_OVERLAY_SETTING_KEYS.commentFontSize),
    textGap: getNumberSetting(TEXT_OVERLAY_SETTING_KEYS.textGap),
  };
}

function readNotificationSettingsInput(): NotificationSettingsInput {
  return {
    hourlyEnabled: getBooleanSetting(NOTIFICATION_SETTING_KEYS.hourlyEnabled),
    quietHoursEnabled: getBooleanSetting(NOTIFICATION_SETTING_KEYS.quietHoursEnabled),
    quietHoursStartHour: getNumberSetting(NOTIFICATION_SETTING_KEYS.quietHoursStartHour),
    quietHoursEndHour: getNumberSetting(NOTIFICATION_SETTING_KEYS.quietHoursEndHour),
  };
}

function writeTextOverlaySettings(settings: TextOverlaySettings): void {
  setStringSetting(TEXT_OVERLAY_SETTING_KEYS.timeFont, settings.timeFont);
  setNumberSetting(TEXT_OVERLAY_SETTING_KEYS.timeFontSize, settings.timeFontSize);
  setStringSetting(TEXT_OVERLAY_SETTING_KEYS.commentFont, settings.commentFont);
  setNumberSetting(TEXT_OVERLAY_SETTING_KEYS.commentFontSize, settings.commentFontSize);
  setNumberSetting(TEXT_OVERLAY_SETTING_KEYS.textGap, settings.textGap);
}

function writeNotificationSettings(settings: NotificationSettings): void {
  setBooleanSetting(NOTIFICATION_SETTING_KEYS.hourlyEnabled, settings.hourlyEnabled);
  setBooleanSetting(NOTIFICATION_SETTING_KEYS.quietHoursEnabled, settings.quietHoursEnabled);
  setNumberSetting(NOTIFICATION_SETTING_KEYS.quietHoursStartHour, settings.quietHoursStartHour);
  setNumberSetting(NOTIFICATION_SETTING_KEYS.quietHoursEndHour, settings.quietHoursEndHour);
}

export function getTextOverlaySettings(): TextOverlaySettings {
  return normalizeTextOverlaySettings(
    readTextOverlaySettingsInput(),
    DEFAULT_TEXT_OVERLAY_SETTINGS,
  );
}

export function getNotificationSettings(): NotificationSettings {
  return normalizeNotificationSettings(
    readNotificationSettingsInput(),
    DEFAULT_NOTIFICATION_SETTINGS,
  );
}

export function getAppSettings(): AppSettings {
  return {
    textOverlay: getTextOverlaySettings(),
    notifications: getNotificationSettings(),
  };
}

export function setTextOverlaySettings(settings: TextOverlaySettings): void {
  writeTextOverlaySettings(
    normalizeTextOverlaySettings(settings, DEFAULT_TEXT_OVERLAY_SETTINGS),
  );
}

export function setNotificationSettings(settings: NotificationSettings): void {
  writeNotificationSettings(
    normalizeNotificationSettings(settings, DEFAULT_NOTIFICATION_SETTINGS),
  );
}

export function setAppSettings(settings: AppSettings): void {
  writeTextOverlaySettings(
    normalizeTextOverlaySettings(settings.textOverlay, DEFAULT_TEXT_OVERLAY_SETTINGS),
  );
  writeNotificationSettings(
    normalizeNotificationSettings(settings.notifications, DEFAULT_NOTIFICATION_SETTINGS),
  );
}
