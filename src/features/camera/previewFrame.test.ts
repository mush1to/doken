import { describe, expect, it } from '@jest/globals';
import type { CameraControlDefinition } from './previewFrame';
import {
  COLUMN_EDGE_MARGIN,
  COLUMN_SQUARE_MIN_SIZE,
  CONTROL_GAP,
  CONTROLS_EDGE_OFFSET,
  fitPreviewFrame,
  getErrorChipMaxWidth,
  getLandscapeOverlayOffset,
  getPreviewAspectRatio,
  getPreviewBands,
  layoutCameraControls,
  SQUARE_BUTTON_SIZE,
} from './previewFrame';

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const RECORDING_16_9 = { width: 1920, height: 1080 };
const CONTROLS: CameraControlDefinition[] = [
  { key: 'comment', placement: 'aboveRecord' },
  { key: 'flip', placement: 'aboveRecord' },
  { key: 'zoom-1', placement: 'zoom' },
  { key: 'zoom-2', placement: 'zoom' },
  { key: 'zoom-3', placement: 'zoom' },
  { key: 'duration', placement: 'belowRecord' },
];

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
const TOO_SHORT_SCREEN = { screen: { width: 504, height: 240 }, insets: NO_INSETS };
const FITTING_NARROW_SCREENS = [
  { screen: { width: 667, height: 375 }, insets: NO_INSETS },
  { screen: { width: 640, height: 360 }, insets: NO_INSETS },
  { screen: { width: 568, height: 320 }, insets: { ...NO_INSETS, bottom: 24 } },
  { screen: { width: 1280, height: 800 }, insets: { ...NO_INSETS, top: 24, bottom: 24 } },
];
const NARROW_SCREENS = [...FITTING_NARROW_SCREENS, TOO_SHORT_SCREEN];
const LANDSCAPE_SCREENS = [...WIDE_SCREENS, ...NARROW_SCREENS];

function layoutColumn(
  screen: { width: number; height: number },
  insets: typeof NO_INSETS,
  frame: ReturnType<typeof fitPreviewFrame>,
  definitions = CONTROLS,
) {
  const layout = layoutCameraControls(screen, insets, frame, definitions);

  if (layout.column === null) {
    throw new Error('横向きの画面ではない');
  }

  const rectsAt = (placement: CameraControlDefinition['placement']) =>
    layout.controls
      .filter((control) => control.placement === placement)
      .map((control) => control.rect);

  return {
    layout,
    record: layout.column.record,
    zoomRects: rectsAt('zoom'),
    columnRects: [...rectsAt('aboveRecord'), layout.column.record, ...rectsAt('belowRecord')],
  };
}

function layoutLandscape(
  { screen, insets }: (typeof LANDSCAPE_SCREENS)[number],
  definitions = CONTROLS,
) {
  const frame = fitPreviewFrame(
    screen,
    getPreviewBands(insets, true),
    getPreviewAspectRatio(RECORDING_16_9, true),
  );

  return { frame, ...layoutColumn(screen, insets, frame, definitions) };
}

function layoutColumnWithSpareWidth(spareWidth: number) {
  const frame = { left: 0, top: 0, width: 800, height: 450 };
  const screen = { width: frame.width + spareWidth, height: frame.height };

  return layoutColumn(screen, NO_INSETS, frame);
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
  it('最小の大きさで縦に収まる横向き画面では全ボタンがセーフエリアに収まる', () => {
    for (const landscape of [...WIDE_SCREENS, ...FITTING_NARROW_SCREENS]) {
      const { screen, insets } = landscape;

      for (const rect of layoutLandscape(landscape).columnRects) {
        expect(rect.left).toBeGreaterThanOrEqual(insets.left);
        expect(rect.top).toBeGreaterThanOrEqual(insets.top);
        expect(rect.left + rect.width).toBeLessThanOrEqual(screen.width - insets.right);
        expect(rect.top + rect.height).toBeLessThanOrEqual(screen.height - insets.bottom);
      }
    }
  });

  it('枠の右の空きが 80 以上なら録画ボタンを枠の外に置き、80 未満なら枠に重ねる', () => {
    expect(layoutColumnWithSpareWidth(80).record.left).toBe(800 + CONTROLS_EDGE_OFFSET);
    expect(layoutColumnWithSpareWidth(79).record.left).toBeLessThan(800);
  });

  it('録画ボタンの上にコメントと切替、下に録画時間が間隔 10 で並び、中心の x が揃う', () => {
    for (const landscape of LANDSCAPE_SCREENS) {
      const { columnRects } = layoutLandscape(landscape);

      columnRects.slice(1).forEach((rect, index) => {
        const above = columnRects[index];

        expect(rect.top - (above.top + above.height)).toBeCloseTo(CONTROL_GAP);
        expect(rect.left + rect.width / 2).toBeCloseTo(above.left + above.width / 2);
      });
    }
  });

  it('縦に収まらない画面でも録画ボタンの中心はセーフエリアの縦中央にある', () => {
    for (const landscape of LANDSCAPE_SCREENS) {
      const { screen, insets } = landscape;
      const { record } = layoutLandscape(landscape);

      expect(record.top + record.height / 2).toBeCloseTo(
        (insets.top + screen.height - insets.bottom) / 2,
      );
    }
  });

  it('縦に収まる横向き画面では列の上下の端がセーフエリアの端から余白の下限以上離れる', () => {
    for (const landscape of [...WIDE_SCREENS, ...FITTING_NARROW_SCREENS]) {
      const { screen, insets } = landscape;

      for (const rect of layoutLandscape(landscape).columnRects) {
        expect(rect.top - insets.top).toBeGreaterThanOrEqual(COLUMN_EDGE_MARGIN);
        expect(screen.height - insets.bottom - (rect.top + rect.height)).toBeGreaterThanOrEqual(
          COLUMN_EDGE_MARGIN,
        );
      }
    }
  });

  it('どの横向き画面でもボタンは置き場所ごとの操作の下限を下回らず、録画ボタンがいちばん大きい', () => {
    for (const landscape of LANDSCAPE_SCREENS) {
      const { layout, record } = layoutLandscape(landscape);

      for (const { placement, rect } of layout.controls) {
        expect(rect.width).toBeGreaterThanOrEqual(
          placement === 'zoom' ? SQUARE_BUTTON_SIZE : COLUMN_SQUARE_MIN_SIZE,
        );
        expect(rect.width).toBeLessThan(record.width);
      }
    }
  });

  it('列にボタンを足しても定義の順のまま、録画ボタンともほかのボタンとも重ならない', () => {
    const definitions: CameraControlDefinition[] = [
      { key: 'added-above', placement: 'aboveRecord' },
      ...CONTROLS,
      { key: 'added-below', placement: 'belowRecord' },
    ];

    for (const landscape of LANDSCAPE_SCREENS) {
      const { layout, record } = layoutLandscape(landscape, definitions);
      const rects = [record, ...layout.controls.map((control) => control.rect)];

      expect(layout.controls.map(({ key }) => key)).toEqual(definitions.map(({ key }) => key));

      rects.forEach((rect, index) => {
        for (const other of rects.slice(index + 1)) {
          const apart =
            rect.left + rect.width <= other.left ||
            other.left + other.width <= rect.left ||
            rect.top + rect.height <= other.top ||
            other.top + other.height <= rect.top;

          expect(apart).toBe(true);
        }
      });
    }
  });
});

describe('枠の中の小ボタン', () => {
  it('横向きのズームは枠の内側に収まり、録画ボタンの列と重ならない', () => {
    for (const landscape of LANDSCAPE_SCREENS) {
      const { frame, record, zoomRects } = layoutLandscape(landscape);

      for (const rect of zoomRects) {
        expect(rect.left).toBeGreaterThanOrEqual(frame.left);
        expect(rect.top).toBeGreaterThanOrEqual(frame.top);
        expect(rect.left + rect.width).toBeLessThanOrEqual(
          Math.min(frame.left + frame.width, record.left) - CONTROLS_EDGE_OFFSET,
        );
        expect(rect.top + rect.height).toBeLessThanOrEqual(frame.top + frame.height);
      }
    }
  });

  it('縦向きの 3 列 2 段では元の縦列の順を左から右、上から下に並べる', () => {
    const frame = { left: 0, top: 0, width: 600, height: 300 };
    const { controls } = layoutCameraControls(
      { width: 600, height: 700 },
      NO_INSETS,
      frame,
      CONTROLS,
    );
    const [comment, flip, zoom1, zoom2, zoom3, duration] = controls.map(({ rect }) => rect);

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
      const left = frame.left + offset.left;
      const bottom = frame.top + frame.height - offset.bottom;

      expect(left).toBeCloseTo(insets.left + CONTROLS_EDGE_OFFSET);
      expect(bottom).toBeCloseTo(
        Math.min(screen.height - insets.bottom, frame.top + frame.height) - CONTROLS_EDGE_OFFSET,
      );
    }
  });

  it('エラーの幅は録画ボタンの列が枠に重なる画面でだけ、列とズームの手前までに制限する', () => {
    for (const narrow of NARROW_SCREENS) {
      const { frame, layout, record, zoomRects } = layoutLandscape(narrow);
      const maxWidth = getErrorChipMaxWidth(frame, layout) ?? 0;
      const controlsLeft = Math.min(record.left, ...zoomRects.map((rect) => rect.left));

      expect(maxWidth).toBeGreaterThan(0);
      expect(frame.left + frame.width / 2 + maxWidth / 2).toBeCloseTo(controlsLeft - CONTROL_GAP);
    }

    for (const wide of WIDE_SCREENS) {
      const { frame, layout } = layoutLandscape(wide);

      expect(getErrorChipMaxWidth(frame, layout)).toBeUndefined();
    }
  });
});
