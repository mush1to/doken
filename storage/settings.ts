import { createMMKV, type MMKV } from 'react-native-mmkv';
import {
  TEXT_OVERLAY_FONT_KEYS,
  type TextOverlayFont,
  type TextOverlaySettings,
} from '../types/settings';

const SETTINGS_STORAGE_ID = 'doken.settings';

const TEXT_OVERLAY_SETTING_KEYS = {
  timeFont: 'textOverlay.timeFont',
  timeFontSize: 'textOverlay.timeFontSize',
  commentFont: 'textOverlay.commentFont',
  commentFontSize: 'textOverlay.commentFontSize',
  textGap: 'textOverlay.textGap',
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

export function isTextOverlayFont(value: string | undefined): value is TextOverlayFont {
  return TEXT_OVERLAY_FONT_KEYS.some((key) => key === value);
}

function readFontSizeSetting(key: string, fallback: number): number {
  const value = getNumberSetting(key);

  return value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
}

function readGapSetting(key: string, fallback: number): number {
  const value = getNumberSetting(key);

  return value !== undefined && Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function getTextOverlaySettings(): TextOverlaySettings {
  const timeFont = getStringSetting(TEXT_OVERLAY_SETTING_KEYS.timeFont);
  const commentFont = getStringSetting(TEXT_OVERLAY_SETTING_KEYS.commentFont);

  return {
    timeFont: isTextOverlayFont(timeFont) ? timeFont : DEFAULT_TEXT_OVERLAY_SETTINGS.timeFont,
    timeFontSize: readFontSizeSetting(
      TEXT_OVERLAY_SETTING_KEYS.timeFontSize,
      DEFAULT_TEXT_OVERLAY_SETTINGS.timeFontSize,
    ),
    commentFont: isTextOverlayFont(commentFont)
      ? commentFont
      : DEFAULT_TEXT_OVERLAY_SETTINGS.commentFont,
    commentFontSize: readFontSizeSetting(
      TEXT_OVERLAY_SETTING_KEYS.commentFontSize,
      DEFAULT_TEXT_OVERLAY_SETTINGS.commentFontSize,
    ),
    textGap: readGapSetting(
      TEXT_OVERLAY_SETTING_KEYS.textGap,
      DEFAULT_TEXT_OVERLAY_SETTINGS.textGap,
    ),
  };
}

export function setTextOverlaySettings(settings: TextOverlaySettings): void {
  setStringSetting(TEXT_OVERLAY_SETTING_KEYS.timeFont, settings.timeFont);
  setNumberSetting(TEXT_OVERLAY_SETTING_KEYS.timeFontSize, settings.timeFontSize);
  setStringSetting(TEXT_OVERLAY_SETTING_KEYS.commentFont, settings.commentFont);
  setNumberSetting(TEXT_OVERLAY_SETTING_KEYS.commentFontSize, settings.commentFontSize);
  setNumberSetting(TEXT_OVERLAY_SETTING_KEYS.textGap, settings.textGap);
}
