import { describe, expect, it } from '@jest/globals';
import { describeSelectedChoices } from './exportChoices';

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
});
