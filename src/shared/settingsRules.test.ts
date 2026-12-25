import { describe, expect, it } from '@jest/globals';
import {
  DEFAULT_EXPORT_SETTINGS,
  DEFAULT_TEXT_OVERLAY_SETTINGS,
  clampTextOverlayNumber,
  normalizeExportSettings,
  normalizeQuietHour,
  normalizeTextOverlaySettings,
  resolveQuietHour,
  resolveTextOverlayNumber,
} from './settingsRules';

describe('テキスト設定の編集と読込', () => {
  it('編集時は整数に丸めて上下限へ寄せ、読込時は範囲内の小数を残して範囲外と未知のフォントは代替値にする', () => {
    const fallback = DEFAULT_TEXT_OVERLAY_SETTINGS;

    expect(clampTextOverlayNumber('timeFontSize', 12.4)).toBe(12);
    expect(clampTextOverlayNumber('timeFontSize', 12.5)).toBe(13);
    expect(clampTextOverlayNumber('timeFontSize', 4)).toBe(8);
    expect(clampTextOverlayNumber('timeFontSize', 500)).toBe(128);
    expect(clampTextOverlayNumber('timeFontSize', Number.NaN)).toBe(8);
    expect(clampTextOverlayNumber('textGap', -5)).toBe(0);
    expect(clampTextOverlayNumber('textGap', 200)).toBe(120);

    expect(resolveTextOverlayNumber('timeFontSize', 12.5, 96)).toBe(12.5);
    expect(resolveTextOverlayNumber('timeFontSize', 129, 96)).toBe(96);
    expect(resolveTextOverlayNumber('timeFontSize', undefined, 96)).toBe(96);
    expect(resolveTextOverlayNumber('timeFontSize', Number.NaN, 96)).toBe(96);

    expect(
      normalizeTextOverlaySettings(
        {
          timeFont: 'unknown-font',
          timeFontSize: 12.5,
          commentFont: 'FORMUDPGothic-Bold',
          commentFontSize: 7,
          textGap: 0,
        },
        fallback,
      ),
    ).toEqual({
      timeFont: fallback.timeFont,
      timeFontSize: 12.5,
      commentFont: 'FORMUDPGothic-Bold',
      commentFontSize: fallback.commentFontSize,
      textGap: 0,
    });
  });
});

describe('休止時間の正規化と検証', () => {
  it('編集値は24時間で巡回する値にし、読込値は0〜23の整数だけを受け付ける', () => {
    expect(normalizeQuietHour(24)).toBe(0);
    expect(normalizeQuietHour(-1)).toBe(23);
    expect(normalizeQuietHour(23.6)).toBe(0);
    expect(normalizeQuietHour(Number.NaN)).toBe(0);

    expect(resolveQuietHour(23, 22)).toBe(23);
    expect(resolveQuietHour(0, 22)).toBe(0);
    expect(resolveQuietHour(24, 22)).toBe(22);
    expect(resolveQuietHour(7.5, 22)).toBe(22);
    expect(resolveQuietHour(undefined, 7)).toBe(7);
  });
});

describe('書き出し設定の読込', () => {
  it('未保存なら時刻のシンプル表示をオフにし、保存済みの値はそのまま使う', () => {
    expect(normalizeExportSettings({ simpleTime: undefined }, DEFAULT_EXPORT_SETTINGS)).toEqual({
      simpleTime: false,
    });
    expect(normalizeExportSettings({ simpleTime: true }, DEFAULT_EXPORT_SETTINGS)).toEqual({
      simpleTime: true,
    });
  });
});
