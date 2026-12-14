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
  it('1080p を目標に 60fps を優先し、次に 30fps、どちらも不可なら制約なしと0fpsにする', () => {
    expect(createRecordingFormatPlan((fps) => fps <= 60)).toEqual({
      targetResolution: { width: 1920, height: 1080 },
      constraints: [{ fps: 60 }],
      requestedFps: 60,
    });
    expect(createRecordingFormatPlan((fps) => fps <= 30)).toEqual({
      targetResolution: { width: 1920, height: 1080 },
      constraints: [{ fps: 30 }],
      requestedFps: 30,
    });
    expect(createRecordingFormatPlan(() => false)).toEqual({
      targetResolution: { width: 1920, height: 1080 },
      constraints: [],
      requestedFps: 0,
    });
  });
});
