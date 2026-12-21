import { describe, expect, it } from '@jest/globals';
import { fitPreviewFrame, getPreviewAspectRatio } from './previewFrame';

const NO_BANDS = { top: 0, right: 0, bottom: 0, left: 0 };

describe('プレビュー枠', () => {
  it('枠の縦横比は画面の向きに合わせた録画の縦横比と一致する', () => {
    const cases = [
      { screen: { width: 844, height: 390 }, resolution: { width: 1440, height: 1080 } },
      { screen: { width: 844, height: 390 }, resolution: { width: 3840, height: 2160 } },
      { screen: { width: 390, height: 844 }, resolution: { width: 1920, height: 1080 } },
    ];

    for (const { screen, resolution } of cases) {
      const landscape = screen.width > screen.height;
      const frame = fitPreviewFrame(screen, NO_BANDS, getPreviewAspectRatio(resolution, landscape));
      const recordingRatio = resolution.width / resolution.height;

      expect(frame.width / frame.height).toBeCloseTo(
        landscape ? recordingRatio : 1 / recordingRatio,
      );
    }
  });

  it('画面と録画の縦横比が近くても枠はボタン帯に食い込まない', () => {
    const screen = { width: 390, height: 844 };
    const bands = { top: 115, right: 10, bottom: 150, left: 10 };
    const frame = fitPreviewFrame(
      screen,
      bands,
      getPreviewAspectRatio({ width: 1920, height: 1080 }, false),
    );

    expect(frame.top).toBeGreaterThanOrEqual(bands.top);
    expect(frame.left).toBeGreaterThanOrEqual(bands.left);
    expect(frame.top + frame.height).toBeLessThanOrEqual(screen.height - bands.bottom);
    expect(frame.left + frame.width).toBeLessThanOrEqual(screen.width - bands.right);
  });
});
