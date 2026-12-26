import { describe, expect, it } from '@jest/globals';
import type { ClipFormat, SelectionClip } from './exportTypes';
import { describeClipMix, normalizeClips, resolveSelectedClips } from './exportSelection';

function clip(
  id: string,
  startedAt: number,
  durationMs = 1000,
  format: ClipFormat | null = null,
): SelectionClip {
  return { id, dayId: 'day-1', startedAt, durationMs, isMuted: false, format };
}

const FHD_30: ClipFormat = { width: 1080, height: 1920, fps: 30 };
const FHD_60: ClipFormat = { width: 1080, height: 1920, fps: 60 };
const SD_30: ClipFormat = { width: 720, height: 1280, fps: 30 };

describe('選択対象クリップの正規化', () => {
  it('空のIDを捨て、同じIDは先に現れたものを残し、開始時刻とIDの順に並べ、入力を書き換えない', () => {
    const input: SelectionClip[] = [
      clip('b', 200),
      clip('c', 100),
      clip('', 50),
      clip('b', 300),
      clip('a', 100),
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
  it('解像度か fps のどちらかが揃わないだけで混在とし、形式が不明な1件でも混在として数える', () => {
    const sameFormat = describeClipMix([
      clip('a', 100, 1000, FHD_30),
      clip('b', 200, 1000, FHD_30),
    ]);

    expect(sameFormat.resolutionMixed).toBe(false);
    expect(sameFormat.frameRateMixed).toBe(false);
    expect(sameFormat.unknownFormatCount).toBe(0);

    const mixedFrameRate = describeClipMix([
      clip('a', 100, 1000, FHD_60),
      clip('b', 200, 1000, FHD_30),
    ]);

    expect(mixedFrameRate.resolutionMixed).toBe(false);
    expect(mixedFrameRate.frameRateMixed).toBe(true);

    const mixedResolution = describeClipMix([
      clip('a', 100, 1000, FHD_30),
      clip('b', 200, 1000, SD_30),
    ]);

    expect(mixedResolution.resolutionMixed).toBe(true);
    expect(mixedResolution.frameRateMixed).toBe(false);

    const withUnknown = describeClipMix([clip('a', 100, 1000, FHD_30), clip('b', 200, 1000, null)]);

    expect(withUnknown.unknownFormatCount).toBe(1);
    expect(withUnknown.resolutionMixed).toBe(true);
    expect(withUnknown.frameRateMixed).toBe(true);

    const allUnknown = describeClipMix([clip('a', 100, 1000, null)]);

    expect(allUnknown.resolutionMixed).toBe(true);
    expect(allUnknown.frameRateMixed).toBe(true);
    expect(allUnknown.unknownFormatCount).toBe(1);
  });

  it('書き出しの整数 fps に丸めて差が 1 以内なら混在にせず、差が 2 以上なら混在とする', () => {
    const withinTolerance = describeClipMix([
      clip('a', 100, 1000, { width: 1080, height: 1920, fps: 59.94 }),
      clip('b', 200, 1000, { width: 1080, height: 1920, fps: 59.4 }),
    ]);

    expect(withinTolerance.resolutionMixed).toBe(false);
    expect(withinTolerance.frameRateMixed).toBe(false);
    expect(withinTolerance.unknownFormatCount).toBe(0);

    const overTolerance = describeClipMix([
      clip('a', 100, 1000, { width: 1080, height: 1920, fps: 60 }),
      clip('b', 200, 1000, { width: 1080, height: 1920, fps: 58.4 }),
    ]);

    expect(overTolerance.resolutionMixed).toBe(false);
    expect(overTolerance.frameRateMixed).toBe(true);
    expect(overTolerance.unknownFormatCount).toBe(0);
  });
});
