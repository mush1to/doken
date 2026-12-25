import { createMMKV, type MMKV } from 'react-native-mmkv';
import {
  DEFAULT_EXPORT_SETTINGS,
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_TEXT_OVERLAY_SETTINGS,
  normalizeExportSettings,
  normalizeNotificationSettings,
  normalizeTextOverlaySettings,
} from '../settingsRules';
import type {
  AppSettings,
  ExportSettings,
  NotificationSettings,
  TextOverlaySettings,
} from '../types/settings';

const SETTINGS_STORAGE_ID = 'doken.settings';

type SettingKind = 'boolean' | 'number' | 'string';

type SettingKindOf<Value> = Value extends boolean
  ? 'boolean'
  : Value extends number
    ? 'number'
    : 'string';

type SettingField<Value> = {
  readonly key: string;
  readonly kind: SettingKindOf<Value>;
};

type SettingFields<Settings> = {
  readonly [K in keyof Settings]: SettingField<Settings[K]>;
};

const TEXT_OVERLAY_SETTING_FIELDS: SettingFields<TextOverlaySettings> = {
  timeFont: { key: 'textOverlay.timeFont', kind: 'string' },
  timeFontSize: { key: 'textOverlay.timeFontSize', kind: 'number' },
  commentFont: { key: 'textOverlay.commentFont', kind: 'string' },
  commentFontSize: { key: 'textOverlay.commentFontSize', kind: 'number' },
  textGap: { key: 'textOverlay.textGap', kind: 'number' },
};

const NOTIFICATION_SETTING_FIELDS: SettingFields<NotificationSettings> = {
  hourlyEnabled: { key: 'notification.hourlyEnabled', kind: 'boolean' },
  quietHoursEnabled: { key: 'notification.quietHoursEnabled', kind: 'boolean' },
  quietHoursStartHour: { key: 'notification.quietHoursStartHour', kind: 'number' },
  quietHoursEndHour: { key: 'notification.quietHoursEndHour', kind: 'number' },
};

const EXPORT_SETTING_FIELDS: SettingFields<ExportSettings> = {
  simpleTime: { key: 'export.simpleTime', kind: 'boolean' },
};

let settingsStorage: MMKV | undefined;

function getSettingsStorage(): MMKV {
  settingsStorage ??= createMMKV({ id: SETTINGS_STORAGE_ID });

  return settingsStorage;
}

function writeSettingValue(key: string, value: string | number | boolean): void {
  getSettingsStorage().set(key, value);
}

function getStringSetting(key: string): string | undefined {
  return getSettingsStorage().getString(key);
}

function getBooleanSetting(key: string): boolean | undefined {
  return getSettingsStorage().getBoolean(key);
}

function getNumberSetting(key: string): number | undefined {
  return getSettingsStorage().getNumber(key);
}

function readSettingValue(key: string, kind: SettingKind): string | number | boolean | undefined {
  if (kind === 'boolean') {
    return getBooleanSetting(key);
  }

  if (kind === 'number') {
    return getNumberSetting(key);
  }

  return getStringSetting(key);
}

function readSettingsInput<Settings>(fields: SettingFields<Settings>): {
  [K in keyof Settings]: Settings[K] | undefined;
} {
  const input: Record<string, string | number | boolean | undefined> = {};

  for (const name of Object.keys(fields) as Extract<keyof Settings, string>[]) {
    input[name] = readSettingValue(fields[name].key, fields[name].kind);
  }

  return input as { [K in keyof Settings]: Settings[K] | undefined };
}

function writeSettings<Settings extends Record<keyof Settings, string | number | boolean>>(
  fields: SettingFields<Settings>,
  settings: Settings,
): void {
  for (const name of Object.keys(fields) as Extract<keyof Settings, string>[]) {
    writeSettingValue(fields[name].key, settings[name]);
  }
}

export function getTextOverlaySettings(): TextOverlaySettings {
  return normalizeTextOverlaySettings(
    readSettingsInput(TEXT_OVERLAY_SETTING_FIELDS),
    DEFAULT_TEXT_OVERLAY_SETTINGS,
  );
}

export function getNotificationSettings(): NotificationSettings {
  return normalizeNotificationSettings(
    readSettingsInput(NOTIFICATION_SETTING_FIELDS),
    DEFAULT_NOTIFICATION_SETTINGS,
  );
}

export function getExportSettings(): ExportSettings {
  return normalizeExportSettings(readSettingsInput(EXPORT_SETTING_FIELDS), DEFAULT_EXPORT_SETTINGS);
}

export function getAppSettings(): AppSettings {
  return {
    textOverlay: getTextOverlaySettings(),
    notifications: getNotificationSettings(),
  };
}

export function setNotificationSettings(settings: NotificationSettings): void {
  writeSettings(
    NOTIFICATION_SETTING_FIELDS,
    normalizeNotificationSettings(settings, DEFAULT_NOTIFICATION_SETTINGS),
  );
}

export function setExportSettings(settings: ExportSettings): void {
  writeSettings(EXPORT_SETTING_FIELDS, normalizeExportSettings(settings, DEFAULT_EXPORT_SETTINGS));
}

export function setAppSettings(settings: AppSettings): void {
  writeSettings(
    TEXT_OVERLAY_SETTING_FIELDS,
    normalizeTextOverlaySettings(settings.textOverlay, DEFAULT_TEXT_OVERLAY_SETTINGS),
  );
  writeSettings(
    NOTIFICATION_SETTING_FIELDS,
    normalizeNotificationSettings(settings.notifications, DEFAULT_NOTIFICATION_SETTINGS),
  );
}
