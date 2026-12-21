import { describe, expect, it } from '@jest/globals';
import type {
  AppSettings,
  NotificationSettings,
  TextOverlaySettings,
} from '../../shared/types/settings';
import { areAppSettingsEqual, canSaveAppSettings, stepAppSettingsField } from './settingsDraft';

const SAVED: AppSettings = {
  textOverlay: {
    timeFont: 'rounded-mgenplus-1p-heavy',
    timeFontSize: 96,
    commentFont: 'FORMUDPGothic-Regular',
    commentFontSize: 48,
    textGap: 0,
  },
  notifications: {
    hourlyEnabled: false,
    quietHoursEnabled: true,
    quietHoursStartHour: 22,
    quietHoursEndHour: 7,
  },
};

function replaceTextOverlay(
  settings: AppSettings,
  patch: Partial<TextOverlaySettings>,
): AppSettings {
  return { ...settings, textOverlay: { ...settings.textOverlay, ...patch } };
}

function replaceNotifications(
  settings: AppSettings,
  patch: Partial<NotificationSettings>,
): AppSettings {
  return { ...settings, notifications: { ...settings.notifications, ...patch } };
}

describe('設定の保存可否', () => {
  it('9項目の値だけで比較し、内容が同じなら参照が違っても保存不可、1項目でも違えば保存可にする', () => {
    const copy: AppSettings = {
      textOverlay: { ...SAVED.textOverlay },
      notifications: { ...SAVED.notifications },
    };

    expect(areAppSettingsEqual(SAVED, copy)).toBe(true);
    expect(canSaveAppSettings(SAVED, copy)).toBe(false);

    const variants: AppSettings[] = [
      replaceTextOverlay(SAVED, { timeFont: 'FORMUDPGothic-Bold' }),
      replaceTextOverlay(SAVED, { timeFontSize: 100 }),
      replaceTextOverlay(SAVED, { commentFont: 'rounded-mgenplus-1p-regular' }),
      replaceTextOverlay(SAVED, { commentFontSize: 52 }),
      replaceTextOverlay(SAVED, { textGap: 4 }),
      replaceNotifications(SAVED, { hourlyEnabled: true }),
      replaceNotifications(SAVED, { quietHoursEnabled: false }),
      replaceNotifications(SAVED, { quietHoursStartHour: 23 }),
      replaceNotifications(SAVED, { quietHoursEndHour: 6 }),
    ];

    expect(variants).toHaveLength(9);
    expect(variants.every((variant) => canSaveAppSettings(SAVED, variant))).toBe(true);
  });
});

describe('ステッパーの操作', () => {
  it('数値項目は4刻みで上下限に止まり、休止時刻は23の次が0、0の前が23になり、元の設定を書き換えない', () => {
    const snapshot: AppSettings = JSON.parse(JSON.stringify(SAVED));

    expect(stepAppSettingsField(SAVED, 'textGap', 1).textOverlay.textGap).toBe(4);
    expect(stepAppSettingsField(SAVED, 'timeFontSize', 1).textOverlay.timeFontSize).toBe(100);
    expect(
      stepAppSettingsField(replaceTextOverlay(SAVED, { timeFontSize: 8 }), 'timeFontSize', -1)
        .textOverlay.timeFontSize,
    ).toBe(8);
    expect(
      stepAppSettingsField(replaceTextOverlay(SAVED, { textGap: 120 }), 'textGap', 1).textOverlay
        .textGap,
    ).toBe(120);
    expect(
      stepAppSettingsField(
        replaceNotifications(SAVED, { quietHoursStartHour: 23 }),
        'quietHoursStartHour',
        1,
      ).notifications.quietHoursStartHour,
    ).toBe(0);
    expect(
      stepAppSettingsField(
        replaceNotifications(SAVED, { quietHoursEndHour: 0 }),
        'quietHoursEndHour',
        -1,
      ).notifications.quietHoursEndHour,
    ).toBe(23);

    expect(SAVED).toEqual(snapshot);
  });
});
