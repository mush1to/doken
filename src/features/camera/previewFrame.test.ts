import { describe, expect, it } from '@jest/globals';
import {
  CONTROL_GAP,
  CONTROLS_EDGE_OFFSET,
  fitPreviewFrame,
  getErrorChipMaxWidth,
  getLandscapeOverlayOffset,
  getPreviewAspectRatio,
  getPreviewBands,
  layoutPreviewControls,
  layoutRecordColumn,
  PREVIEW_CONTROL_GRID_COLUMNS,
  PREVIEW_FRAME_BORDER_WIDTH,
} from './previewFrame';

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const RECORDING_16_9 = { width: 1920, height: 1080 };
const RAIL_BUTTON_COUNT = 6;
const ZOOM_BUTTON_COUNT = 3;

const WIDE_SCREENS = [
  {
    screen: { width: 959, height: 442.6 },
    insets: { top: 0, right: 47.95, bottom: 0, left: 35.23 },
  },
  {
    screen: { width: 914.3, height: 411.4 },
    insets: { top: 0, right: 0, bottom: 24, left: 51.81 },
  },
];
const NARROW_SCREENS = [
  { screen: { width: 667, height: 375 }, insets: NO_INSETS },
  { screen: { width: 640, height: 360 }, insets: NO_INSETS },
  { screen: { width: 568, height: 320 }, insets: { ...NO_INSETS, bottom: 24 } },
  { screen: { width: 1280, height: 800 }, insets: { ...NO_INSETS, top: 24, bottom: 24 } },
];
const LANDSCAPE_SCREENS = [...WIDE_SCREENS, ...NARROW_SCREENS];

function layoutLandscape({ screen, insets }: (typeof LANDSCAPE_SCREENS)[number]) {
  const frame = fitPreviewFrame(
    screen,
    getPreviewBands(insets, true),
    getPreviewAspectRatio(RECORDING_16_9, true),
  );
  const column = layoutRecordColumn(screen, insets, frame);
  const zoom = layoutPreviewControls(frame, ZOOM_BUTTON_COUNT, column.record.left);

  return { frame, column, zoom };
}

function layoutColumnWithSpareWidth(spareWidth: number) {
  const frame = { left: 0, top: 0, width: 800, height: 450 };
  const screen = { width: frame.width + spareWidth, height: frame.height };

  return layoutRecordColumn(screen, NO_INSETS, frame);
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

  it('縦向きの枠はセーフエリアと録画ボタンのタイルに食い込まない', () => {
    const screen = { width: 390, height: 844 };
    const bands = getPreviewBands({ top: 47, right: 0, bottom: 34, left: 0 }, false);
    const frame = fitPreviewFrame(screen, bands, getPreviewAspectRatio(RECORDING_16_9, false));

    expect(frame.top).toBeGreaterThanOrEqual(bands.top);
    expect(frame.left).toBeGreaterThanOrEqual(bands.left);
    expect(frame.top + frame.height).toBeLessThanOrEqual(screen.height - bands.bottom);
    expect(frame.left + frame.width).toBeLessThanOrEqual(screen.width - bands.right);
  });

  it('録画より横長の画面では枠が左端から画面の高さいっぱいに広がる', () => {
    for (const wide of WIDE_SCREENS) {
      const { frame } = layoutLandscape(wide);

      expect(frame.left).toBe(0);
      expect(frame.top).toBeCloseTo(0);
      expect(frame.height).toBeCloseTo(wide.screen.height);
    }
  });

  it('録画より縦に長い横向き画面では枠が画面の幅いっぱいになり上下中央に置かれる', () => {
    const screen = { width: 1280, height: 800 };
    const { frame } = layoutLandscape({ screen, insets: { ...NO_INSETS, top: 24, bottom: 24 } });

    expect(frame.left).toBe(0);
    expect(frame.width).toBe(screen.width);
    expect(frame.top).toBeCloseTo(screen.height - (frame.top + frame.height));
  });
});

describe('録画ボタンの列', () => {
  it('どの横向き画面でも全ボタンがセーフエリアに収まる', () => {
    for (const landscape of LANDSCAPE_SCREENS) {
      const { screen, insets } = landscape;

      for (const rect of Object.values(layoutLandscape(landscape).column)) {
        expect(rect.left).toBeGreaterThanOrEqual(insets.left);
        expect(rect.top).toBeGreaterThanOrEqual(insets.top);
        expect(rect.left + rect.width).toBeLessThanOrEqual(screen.width - insets.right);
        expect(rect.top + rect.height).toBeLessThanOrEqual(screen.height - insets.bottom);
      }
    }
  });

  it('枠の右の空きが 80 以上なら録画ボタンを 48 から 84 で空きに収め、80 未満なら 84 で枠に重ねる', () => {
    const recordSizes = [79, 80, 116, 148].map(
      (spareWidth) => layoutColumnWithSpareWidth(spareWidth).record.width,
    );

    expect(recordSizes).toEqual([84, 48, 84, 84]);
    expect(layoutColumnWithSpareWidth(80).record.left).toBe(800 + CONTROLS_EDGE_OFFSET);
    expect(layoutColumnWithSpareWidth(79).record.left).toBeLessThan(800);
  });

  it('小ボタンは録画ボタンの 8 割で 44 を下回らず、録画ボタンより小さい', () => {
    const sizes = [80, 100, 116].map((spareWidth) => {
      const { comment, record } = layoutColumnWithSpareWidth(spareWidth);

      return [record.width, comment.width];
    });

    expect(sizes).toEqual([
      [48, 44],
      [68, 54],
      [84, 67],
    ]);
  });

  it('コメント・切替・録画・録画時間の順に間隔 10 で縦に並び、中心の x が揃う', () => {
    for (const landscape of LANDSCAPE_SCREENS) {
      const { comment, flip, record, duration } = layoutLandscape(landscape).column;
      const ordered = [comment, flip, record, duration];

      ordered.slice(1).forEach((rect, index) => {
        const above = ordered[index];

        expect(rect.top - (above.top + above.height)).toBeCloseTo(CONTROL_GAP);
        expect(rect.left + rect.width / 2).toBeCloseTo(above.left + above.width / 2);
      });
    }
  });

  it('最小の大きさでも縦に収まらない画面ではセーフエリアの上端に寄せる', () => {
    const screen = { width: 1000, height: 220 };
    const insets = { ...NO_INSETS, top: 20 };
    const { column } = layoutLandscape({ screen, insets });

    expect(column.record.width).toBe(48);
    expect(column.comment.top).toBe(insets.top);
  });
});

describe('枠の中の小ボタン', () => {
  it('横向きのズームは枠線の内側に収まり、録画ボタンの列と重ならない', () => {
    for (const landscape of LANDSCAPE_SCREENS) {
      const { frame, column, zoom } = layoutLandscape(landscape);

      for (const rect of zoom.rects) {
        expect(rect.left).toBeGreaterThanOrEqual(frame.left + PREVIEW_FRAME_BORDER_WIDTH);
        expect(rect.top).toBeGreaterThanOrEqual(frame.top + PREVIEW_FRAME_BORDER_WIDTH);
        expect(rect.left + rect.width).toBeLessThanOrEqual(
          Math.min(frame.left + frame.width, column.record.left) - CONTROLS_EDGE_OFFSET,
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

describe('枠に重ねる表示', () => {
  it('横向きのズーム倍率とエラーは枠とセーフエリアの両方の端から 16 内側に置く', () => {
    for (const landscape of LANDSCAPE_SCREENS) {
      const { screen, insets } = landscape;
      const { frame } = layoutLandscape(landscape);
      const offset = getLandscapeOverlayOffset(screen, insets, frame);
      const left = frame.left + PREVIEW_FRAME_BORDER_WIDTH + offset.left;
      const bottom = frame.top + frame.height - PREVIEW_FRAME_BORDER_WIDTH - offset.bottom;

      expect(left).toBeCloseTo(insets.left + CONTROLS_EDGE_OFFSET);
      expect(bottom).toBeCloseTo(
        Math.min(screen.height - insets.bottom, frame.top + frame.height) - CONTROLS_EDGE_OFFSET,
      );
    }
  });

  it('エラーの幅は録画ボタンの列が枠に重なる画面でだけ、列とズームの手前までに制限する', () => {
    for (const narrow of NARROW_SCREENS) {
      const { frame, column, zoom } = layoutLandscape(narrow);
      const maxWidth = getErrorChipMaxWidth(frame, column, zoom.rects) ?? 0;
      const controlsLeft = Math.min(column.record.left, ...zoom.rects.map((rect) => rect.left));

      expect(maxWidth).toBeGreaterThan(0);
      expect(frame.left + frame.width / 2 + maxWidth / 2).toBeCloseTo(controlsLeft - CONTROL_GAP);
    }

    for (const wide of WIDE_SCREENS) {
      const { frame, column, zoom } = layoutLandscape(wide);

      expect(getErrorChipMaxWidth(frame, column, zoom.rects)).toBeUndefined();
    }
  });

  it('568×320 の画面でも最大幅のエラーの右端はズームの左端から 10 以上離れる', () => {
    const { frame, column, zoom } = layoutLandscape({
      screen: { width: 568, height: 320 },
      insets: { ...NO_INSETS, bottom: 24 },
    });
    const maxWidth = getErrorChipMaxWidth(frame, column, zoom.rects) ?? frame.width;
    const chipRight = frame.left + frame.width / 2 + maxWidth / 2;

    for (const rect of zoom.rects) {
      expect(chipRight).toBeLessThanOrEqual(rect.left - CONTROL_GAP);
    }
  });
});
