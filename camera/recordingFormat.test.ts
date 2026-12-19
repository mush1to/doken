import { describe, expect, it } from '@jest/globals';
import { createRecordingFormatPlan, formatRecordingTimer } from './recordingFormat';

describe('録画タイマーの表示', () => {
  it('上限ありは5.0秒で頭打ちにして上限を併記し、負の経過は0.0秒にする', () => {
    expect(formatRecordingTimer(0)).toBe('0.0s / 5.0s');
    expect(formatRecordingTimer(1234)).toBe('1.2s / 5.0s');
    expect(formatRecordingTimer(9000)).toBe('5.0s / 5.0s');
    expect(formatRecordingTimer(-10)).toBe('0.0s / 5.0s');
  });

  it('無制限は頭打ちにせず上限の代わりに ∞ を併記する', () => {
    expect(formatRecordingTimer(0, true)).toBe('0.0s / ∞');
    expect(formatRecordingTimer(9000, true)).toBe('9.0s / ∞');
    expect(formatRecordingTimer(-10, true)).toBe('0.0s / ∞');
  });
});

describe('録画形式の計画', () => {
  it('4K60 に対応する場合は 16:9 の最大解像度を 60fps で選ぶ', () => {
    expect(
      createRecordingFormatPlan([
        { width: 3840, height: 2160, fpsRanges: [{ min: 30, max: 60 }] },
        { width: 1920, height: 1080, fpsRanges: [{ min: 30, max: 60 }] },
      ]),
    ).toEqual({
      targetResolution: { width: 3840, height: 2160 },
      constraints: [{ fps: 60 }],
      requestedFps: 60,
    });
  });

  it('4K が 30fps までで 1080p が 60fps 対応なら 1080p60 を選ぶ', () => {
    expect(
      createRecordingFormatPlan([
        { width: 3840, height: 2160, fpsRanges: [{ min: 30, max: 30 }] },
        {
          width: 1920,
          height: 1080,
          fpsRanges: [
            { min: 15, max: 30 },
            { min: 30, max: 60 },
          ],
        },
      ]),
    ).toEqual({
      targetResolution: { width: 1920, height: 1080 },
      constraints: [{ fps: 60 }],
      requestedFps: 60,
    });
  });

  it('60fps を出せない場合は 30fps で 16:9 の最大解像度を選ぶ', () => {
    expect(
      createRecordingFormatPlan([
        { width: 1920, height: 1080, fpsRanges: [{ min: 15, max: 30 }] },
        { width: 3840, height: 2160, fpsRanges: [{ min: 15, max: 30 }] },
        { width: 1280, height: 720, fpsRanges: [{ min: 15, max: 30 }] },
      ]),
    ).toEqual({
      targetResolution: { width: 3840, height: 2160 },
      constraints: [{ fps: 30 }],
      requestedFps: 30,
    });
  });

  it('比率の近さは解像度より優先し、4:3 の 4K ではなく 16:9 の 720p を選ぶ', () => {
    expect(
      createRecordingFormatPlan([
        { width: 3840, height: 2880, fpsRanges: [{ min: 30, max: 60 }] },
        { width: 1280, height: 720, fpsRanges: [{ min: 30, max: 60 }] },
      ]),
    ).toEqual({
      targetResolution: { width: 1280, height: 720 },
      constraints: [{ fps: 60 }],
      requestedFps: 60,
    });
  });

  it('60fps も 30fps も選べない場合は 1080p の制約なしと 0fps にする', () => {
    const expected = {
      targetResolution: { width: 1920, height: 1080 },
      constraints: [],
      requestedFps: 0,
    };

    expect(
      createRecordingFormatPlan([{ width: 3840, height: 2160, fpsRanges: [{ min: 1, max: 25 }] }]),
    ).toEqual(expected);
    expect(createRecordingFormatPlan([])).toEqual(expected);
  });
});
