import { describe, expect, it } from '@jest/globals';
import type { ClipFormat, SelectionClip } from './exportTypes';
import { describeSelectedChoices, reconcileFormatDraftWithChoices } from './exportChoices';

function clip(id: string, startedAt: number, format: ClipFormat): SelectionClip {
  return { id, dayId: 'day-1', startedAt, durationMs: 1000, isMuted: false, format };
}

const FHD_30: ClipFormat = { width: 1080, height: 1920, fps: 30 };
const FHD_60: ClipFormat = { width: 1080, height: 1920, fps: 60 };
const SD_30: ClipFormat = { width: 720, height: 1280, fps: 30 };

describe('書き出し形式の選択肢', () => {
  it('選択クリップが0件なら解像度とフレームレートの3つすべてを無効にする', () => {
    const choices = describeSelectedChoices([]);

    expect(choices.resolutionOptions.map((option) => [option.key, option.disabled])).toEqual([
      ['720p', true],
      ['1080p', true],
      ['original', true],
    ]);
    expect(choices.frameRateOptions.map((option) => [option.key, option.disabled])).toEqual([
      ['30fps', true],
      ['60fps', true],
      ['original', true],
    ]);
  });

  it('「オリジナル」の可否を解像度とフレームレートで別々に決め、片方だけ無効ならその欄だけフォールバックする', () => {
    const fpsMixed = describeSelectedChoices([clip('a', 100, FHD_60), clip('b', 200, FHD_30)]);

    expect(fpsMixed.resolutionOptions.map((option) => [option.key, option.disabled])).toEqual([
      ['720p', false],
      ['1080p', false],
      ['original', false],
    ]);
    expect(fpsMixed.frameRateOptions.map((option) => [option.key, option.disabled])).toEqual([
      ['30fps', false],
      ['60fps', false],
      ['original', true],
    ]);
    expect(
      reconcileFormatDraftWithChoices({ resolution: 'original', frameRate: 'original' }, fpsMixed),
    ).toEqual({ resolution: 'original', frameRate: '30fps' });

    const resolutionMixed = describeSelectedChoices([
      clip('a', 100, FHD_30),
      clip('b', 200, SD_30),
    ]);

    expect(
      resolutionMixed.resolutionOptions.map((option) => [option.key, option.disabled]),
    ).toEqual([
      ['720p', false],
      ['1080p', false],
      ['original', true],
    ]);
    expect(resolutionMixed.frameRateOptions.map((option) => [option.key, option.disabled])).toEqual(
      [
        ['30fps', false],
        ['60fps', false],
        ['original', false],
      ],
    );
  });

  it('形式が不明なクリップを1件でも含むと両欄の「オリジナル」を無効にする', () => {
    const choices = describeSelectedChoices([
      clip('a', 100, FHD_30),
      { id: 'b', dayId: 'day-1', startedAt: 200, durationMs: 1000, isMuted: false, format: null },
    ]);

    expect(choices.resolutionOptions.map((option) => [option.key, option.disabled])).toEqual([
      ['720p', false],
      ['1080p', false],
      ['original', true],
    ]);
    expect(choices.frameRateOptions.map((option) => [option.key, option.disabled])).toEqual([
      ['30fps', false],
      ['60fps', false],
      ['original', true],
    ]);
  });
});
