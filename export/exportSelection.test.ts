import { describe, expect, it } from '@jest/globals';
import type { ClipFormat, SelectionClip } from './exportTypes';
import { describeClipMix, normalizeClips, resolveSelectedClips } from './exportSelection';

function clip(
  id: string,
  startedAt: number,
  durationMs = 1000,
  format: ClipFormat | null = null,
): SelectionClip {
  return { id, dayId: 'day-1', startedAt, durationMs, format };
}

const FHD_30: ClipFormat = { width: 1080, height: 1920, fps: 30 };
const FHD_60: ClipFormat = { width: 1080, height: 1920, fps: 60 };
const SD_30: ClipFormat = { width: 720, height: 1280, fps: 30 };

describe('選択対象クリップの正規化', () => {
  it('空のIDを捨て、同じIDは先に現れたものを残し、開始時刻とIDの順に並べ、入力を書き換えない', () => {
    const input: SelectionClip[] = [
      clip('b', 200),
      clip('a', 100),
      clip('', 50),
      clip('b', 300),
      clip('c', 100),
      clip('d', 400),
    ];
    const snapshot = input.map((item) => ({ ...item }));

    expect(normalizeClips(input).map((item) => item.id)).toEqual(['a', 'c', 'b', 'd']);
    expect(normalizeClips(input)[2].startedAt).toBe(200);
    expect(normalizeClips(input).map((item) => item.durationMs)).toEqual([1000, 1000, 1000, 1000]);
    expect(resolveSelectedClips(input, ['d', 'c', 'unknown']).map((item) => item.id)).toEqual([
      'c',
      'd',
    ]);
    expect(input).toEqual(snapshot);
  });
});

describe('形式の混在検出', () => {
  it('解像度か fps のどちらかが揃わないだけで混在とし、形式が不明な1件でも混在として数え、fps は昇順に並べる', () => {
    const sameFormat = describeClipMix([
      clip('a', 100, 1000, FHD_30),
      clip('b', 200, 1000, FHD_30),
    ]);

    expect(sameFormat.resolutionMixed).toBe(false);
    expect(sameFormat.frameRateMixed).toBe(false);
    expect(sameFormat.unknownFormatCount).toBe(0);
    expect(sameFormat.resolutionLabel).toBe('1080×1920');
    expect(sameFormat.frameRateLabel).toBe('30fps');

    const mixedFrameRate = describeClipMix([
      clip('a', 100, 1000, FHD_60),
      clip('b', 200, 1000, FHD_30),
    ]);

    expect(mixedFrameRate.resolutionMixed).toBe(false);
    expect(mixedFrameRate.frameRateMixed).toBe(true);
    expect(mixedFrameRate.frameRates).toEqual([
      { fps: 30, count: 1 },
      { fps: 60, count: 1 },
    ]);
    expect(mixedFrameRate.frameRateLabel).toBe('30fps / 60fps');

    const mixedResolution = describeClipMix([
      clip('a', 100, 1000, FHD_30),
      clip('b', 200, 1000, SD_30),
    ]);

    expect(mixedResolution.resolutionMixed).toBe(true);
    expect(mixedResolution.frameRateMixed).toBe(false);
    expect(mixedResolution.resolutionLabel).toBe('1080×1920 / 720×1280');

    const withUnknown = describeClipMix([clip('a', 100, 1000, FHD_30), clip('b', 200, 1000, null)]);

    expect(withUnknown.unknownFormatCount).toBe(1);
    expect(withUnknown.resolutionMixed).toBe(true);
    expect(withUnknown.frameRateMixed).toBe(true);

    const allUnknown = describeClipMix([clip('a', 100, 1000, null)]);

    expect(allUnknown.resolutionLabel).toBe('解像度不明');
    expect(allUnknown.frameRateLabel).toBe('fps不明');
    expect(allUnknown.resolutions).toEqual([]);
  });
});
