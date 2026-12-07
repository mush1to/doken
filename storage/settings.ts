import { createMMKV, type MMKV } from "react-native-mmkv";

const SETTINGS_STORAGE_ID = "doken.settings";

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
