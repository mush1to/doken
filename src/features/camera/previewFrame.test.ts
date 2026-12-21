import { describe, expect, it } from '@jest/globals';
import {
  fitPreviewFrame,
  getPreviewAspectRatio,
  getPreviewBands,
  layoutPreviewControls,
  PREVIEW_CONTROL_GRID_COLUMNS,
  PREVIEW_FRAME_BORDER_WIDTH,
  RECORD_BAND_DEPTH,
} from './previewFrame';

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const PIXEL_LANDSCAPE_INSETS = { top: 0, right: 0, bottom: 24, left: 45 };
const PIXEL_LANDSCAPE_SCREEN = { width: 914, height: 411 };
const RECORDING_16_9 = { width: 1920, height: 1080 };
const RAIL_BUTTON_COUNT = 6;

function fitLandscapeFrame(
  screen: { width: number; height: number },
  insets: typeof NO_INSETS = NO_INSETS,
) {
  const bands = getPreviewBands(insets, true);

  return {
    bands,
    frame: fitPreviewFrame(screen, bands, getPreviewAspectRatio(RECORDING_16_9, true)),
  };
}

describe('プレビュー枠', () => {
  it('枠の縦横比は画面の向きに合わせた録画の縦横比と一致する', () => {
    const cases = [
      { screen: { width: 844, height: 390 }, resolution: { width: 1440, height: 1080 } },
      { screen: { width: 844, height: 390 }, resolution: { width: 3840, height: 2160 } },
      { screen: { width: 390, height: 844 }, resolution: { width: 1920, height: 1080 } },
    ];

    for (const { screen, resolution } of cases) {
      const landscape = screen.width > screen.height;
      const frame = fitPreviewFrame(
        screen,
        getPreviewBands(NO_INSETS, landscape),
        getPreviewAspectRatio(resolution, landscape),
      );
      const recordingRatio = resolution.width / resolution.height;

      expect(frame.width / frame.height).toBeCloseTo(
        landscape ? recordingRatio : 1 / recordingRatio,
      );
    }
  });

  it('枠はセーフエリアと録画ボタンのタイルに食い込まない', () => {
    const screen = { width: 390, height: 844 };
    const bands = getPreviewBands({ top: 47, right: 0, bottom: 34, left: 0 }, false);
    const frame = fitPreviewFrame(screen, bands, getPreviewAspectRatio(RECORDING_16_9, false));

    expect(frame.top).toBeGreaterThanOrEqual(bands.top);
    expect(frame.left).toBeGreaterThanOrEqual(bands.left);
    expect(frame.top + frame.height).toBeLessThanOrEqual(screen.height - bands.bottom);
    expect(frame.left + frame.width).toBeLessThanOrEqual(screen.width - bands.right);
  });

  it('横向きで高さが先に尽きるときは枠の高さがセーフエリアの高さいっぱいになる', () => {
    const { frame } = fitLandscapeFrame(PIXEL_LANDSCAPE_SCREEN, PIXEL_LANDSCAPE_INSETS);

    expect(frame.top).toBe(PIXEL_LANDSCAPE_INSETS.top);
    expect(frame.height).toBeCloseTo(
      PIXEL_LANDSCAPE_SCREEN.height - PIXEL_LANDSCAPE_INSETS.top - PIXEL_LANDSCAPE_INSETS.bottom,
    );
  });

  it('枠は左の余白に寄せ、残りの幅は右の録画ボタンのタイルに回す', () => {
    const { bands, frame } = fitLandscapeFrame(PIXEL_LANDSCAPE_SCREEN, PIXEL_LANDSCAPE_INSETS);
    const rightTileWidth = PIXEL_LANDSCAPE_SCREEN.width - (frame.left + frame.width);

    expect(frame.left).toBe(bands.left);
    expect(rightTileWidth).toBeGreaterThan(frame.left);
  });

  it('横向きで幅が先に尽きるときも右の録画ボタンのタイルの幅を確保する', () => {
    const screen = { width: 1024, height: 768 };
    const { bands, frame } = fitLandscapeFrame(screen);

    expect(frame.width).toBeCloseTo(screen.width - bands.left - bands.right);
    expect(screen.width - (frame.left + frame.width)).toBeGreaterThanOrEqual(RECORD_BAND_DEPTH);
  });
});

describe('プレビュー枠の小ボタン', () => {
  it('どの画面でも各ボタンの操作面は枠線の内側に収まる', () => {
    const cases = [
      { screen: PIXEL_LANDSCAPE_SCREEN, insets: PIXEL_LANDSCAPE_INSETS, columns: 1 },
      { screen: { width: 844, height: 390 }, insets: NO_INSETS, columns: 1 },
      { screen: { width: 667, height: 375 }, insets: NO_INSETS, columns: 3 },
      { screen: { width: 640, height: 360 }, insets: NO_INSETS, columns: 3 },
      { screen: { width: 568, height: 320 }, insets: NO_INSETS, columns: 3 },
    ];

    for (const { screen, insets, columns } of cases) {
      const { frame } = fitLandscapeFrame(screen, insets);
      const layout = layoutPreviewControls(frame, RAIL_BUTTON_COUNT);

      expect(layout.columns).toBe(columns);

      for (const rect of layout.rects) {
        expect(rect.left).toBeGreaterThanOrEqual(frame.left + PREVIEW_FRAME_BORDER_WIDTH);
        expect(rect.top).toBeGreaterThanOrEqual(frame.top + PREVIEW_FRAME_BORDER_WIDTH);
        expect(rect.left + rect.width).toBeLessThanOrEqual(
          frame.left + frame.width - PREVIEW_FRAME_BORDER_WIDTH,
        );
        expect(rect.top + rect.height).toBeLessThanOrEqual(
          frame.top + frame.height - PREVIEW_FRAME_BORDER_WIDTH,
        );
      }
    }
  });

  it('枠の内寸が 1 列の高さ 314 ちょうどなら 1 列、1 足りなければ 3 列 2 段にする', () => {
    const fits = { left: 0, top: 0, width: 600, height: 314 + PREVIEW_FRAME_BORDER_WIDTH * 2 };
    const short = { ...fits, height: fits.height - 1 };

    expect(layoutPreviewControls(fits, RAIL_BUTTON_COUNT).columns).toBe(1);
    expect(layoutPreviewControls(short, RAIL_BUTTON_COUNT).columns).toBe(
      PREVIEW_CONTROL_GRID_COLUMNS,
    );
  });

  it('3 列 2 段では元の縦列の順を左から右、上から下に並べる', () => {
    const frame = { left: 0, top: 0, width: 600, height: 300 };
    const [comment, flip, zoom1, zoom2, zoom3, duration] = layoutPreviewControls(
      frame,
      RAIL_BUTTON_COUNT,
    ).rects;

    expect(comment.top).toBe(flip.top);
    expect(flip.top).toBe(zoom1.top);
    expect(comment.left).toBeLessThan(flip.left);
    expect(flip.left).toBeLessThan(zoom1.left);
    expect(zoom2.top).toBeGreaterThan(comment.top);
    expect([zoom2.left, zoom3.left, duration.left]).toEqual([comment.left, flip.left, zoom1.left]);
    expect([zoom3.top, duration.top]).toEqual([zoom2.top, zoom2.top]);
  });
});
