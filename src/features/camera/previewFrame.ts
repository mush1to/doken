type Size = {
  width: number;
  height: number;
};

type Insets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type PreviewBands = Insets;

export type PreviewFrame = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type PreviewControlLayout = {
  columns: number;
  rects: PreviewFrame[];
};

export type RecordColumnLayout = {
  comment: PreviewFrame;
  flip: PreviewFrame;
  record: PreviewFrame;
  duration: PreviewFrame;
};

export const CONTROLS_EDGE_OFFSET = 16;
export const RECORD_BUTTON_SIZE = 84;
export const SQUARE_BUTTON_SIZE = 44;
export const CONTROL_GAP = 10;
export const RECORD_BAND_DEPTH = CONTROLS_EDGE_OFFSET * 2 + RECORD_BUTTON_SIZE;
export const PREVIEW_FRAME_BORDER_WIDTH = 3;
export const PREVIEW_CONTROL_GRID_COLUMNS = 3;

const NO_BANDS: PreviewBands = { top: 0, right: 0, bottom: 0, left: 0 };
const RECORD_BUTTON_MIN_SIZE = 48;
const COLUMN_SQUARE_RATIO = 0.8;
const COLUMN_SQUARE_COUNT = 3;

const PREVIEW_DEFAULT_RESOLUTION: Size = { width: 1920, height: 1080 };

export function isLandscapeScreen(screen: Size): boolean {
  return screen.width > screen.height;
}

export function getPreviewAspectRatio(resolution: Size, landscape: boolean): number {
  const long = Math.max(resolution.width, resolution.height);
  const short = Math.min(resolution.width, resolution.height);

  if (!Number.isFinite(long) || !Number.isFinite(short) || short <= 0) {
    return getPreviewAspectRatio(PREVIEW_DEFAULT_RESOLUTION, landscape);
  }

  return landscape ? long / short : short / long;
}

export function getPreviewBands(insets: Insets, landscape: boolean): PreviewBands {
  return landscape
    ? NO_BANDS
    : {
        top: insets.top,
        right: insets.right + CONTROLS_EDGE_OFFSET,
        bottom: insets.bottom + RECORD_BAND_DEPTH,
        left: insets.left + CONTROLS_EDGE_OFFSET,
      };
}

export function fitPreviewFrame(
  screen: Size,
  bands: PreviewBands,
  aspectRatio: number,
): PreviewFrame {
  const areaWidth = Math.max(screen.width - bands.left - bands.right, 0);
  const areaHeight = Math.max(screen.height - bands.top - bands.bottom, 0);
  const width = Math.min(areaWidth, areaHeight * aspectRatio);
  const height = width / aspectRatio;

  return {
    left: bands.left,
    top: bands.top + (areaHeight - height) / 2,
    width,
    height,
  };
}

function stackLength(count: number): number {
  return count * SQUARE_BUTTON_SIZE + Math.max(count - 1, 0) * CONTROL_GAP;
}

export function layoutPreviewControls(
  frame: PreviewFrame,
  count: number,
  rightLimit = frame.left + frame.width,
): PreviewControlLayout {
  const innerTop = frame.top + PREVIEW_FRAME_BORDER_WIDTH;
  const innerBottom = frame.top + frame.height - PREVIEW_FRAME_BORDER_WIDTH;
  const columns = innerBottom - innerTop >= stackLength(count) ? 1 : PREVIEW_CONTROL_GRID_COLUMNS;
  const rows = Math.ceil(count / columns);
  const width = stackLength(Math.min(columns, count));
  const height = stackLength(rows);
  const left = Math.min(frame.left + frame.width, rightLimit) - CONTROLS_EDGE_OFFSET - width;
  const top = Math.max(
    innerTop,
    Math.min(frame.top + (frame.height - height) / 2, innerBottom - height),
  );
  const pitch = SQUARE_BUTTON_SIZE + CONTROL_GAP;

  return {
    columns,
    rects: Array.from({ length: count }, (_, index) => ({
      left: left + (index % columns) * pitch,
      top: top + Math.floor(index / columns) * pitch,
      width: SQUARE_BUTTON_SIZE,
      height: SQUARE_BUTTON_SIZE,
    })),
  };
}

function getColumnSquareSize(recordSize: number): number {
  return Math.max(SQUARE_BUTTON_SIZE, Math.round(recordSize * COLUMN_SQUARE_RATIO));
}

function getColumnHeight(recordSize: number): number {
  return (
    recordSize +
    COLUMN_SQUARE_COUNT * getColumnSquareSize(recordSize) +
    COLUMN_SQUARE_COUNT * CONTROL_GAP
  );
}

function shrinkRecordSizeToHeight(recordSize: number, availableHeight: number): number {
  let size = recordSize;

  while (size > RECORD_BUTTON_MIN_SIZE && getColumnHeight(size) > availableHeight) {
    size -= 1;
  }

  return size;
}

export function layoutRecordColumn(
  screen: Size,
  insets: Insets,
  frame: PreviewFrame,
): RecordColumnLayout {
  const frameRight = frame.left + frame.width;
  const safeRight = screen.width - insets.right;
  const bandButtonWidth = safeRight - frameRight - CONTROLS_EDGE_OFFSET * 2;
  const besideFrame = bandButtonWidth >= RECORD_BUTTON_MIN_SIZE;
  const availableHeight = screen.height - insets.top - insets.bottom;
  const recordSize = shrinkRecordSizeToHeight(
    besideFrame ? Math.round(Math.min(bandButtonWidth, RECORD_BUTTON_SIZE)) : RECORD_BUTTON_SIZE,
    availableHeight,
  );
  const squareSize = getColumnSquareSize(recordSize);
  const centerX = besideFrame
    ? (frameRight + safeRight) / 2
    : safeRight - CONTROLS_EDGE_OFFSET - recordSize / 2;
  const top = insets.top + Math.max((availableHeight - getColumnHeight(recordSize)) / 2, 0);
  const squarePitch = squareSize + CONTROL_GAP;
  const recordTop = top + squarePitch * 2;
  const rectAt = (size: number, rectTop: number): PreviewFrame => ({
    left: centerX - size / 2,
    top: rectTop,
    width: size,
    height: size,
  });

  return {
    comment: rectAt(squareSize, top),
    flip: rectAt(squareSize, top + squarePitch),
    record: rectAt(recordSize, recordTop),
    duration: rectAt(squareSize, recordTop + recordSize + CONTROL_GAP),
  };
}

export function getLandscapeOverlayOffset(
  screen: Size,
  insets: Insets,
  frame: PreviewFrame,
): { left: number; bottom: number } {
  const frameBottom = frame.top + frame.height;
  const visibleLeft = Math.max(insets.left, frame.left);
  const visibleBottom = Math.min(screen.height - insets.bottom, frameBottom);
  const edgeOffset = CONTROLS_EDGE_OFFSET - PREVIEW_FRAME_BORDER_WIDTH;

  return {
    left: visibleLeft - frame.left + edgeOffset,
    bottom: frameBottom - visibleBottom + edgeOffset,
  };
}

export function getErrorChipMaxWidth(
  frame: PreviewFrame,
  column: RecordColumnLayout,
  zoomRects: readonly PreviewFrame[],
): number | undefined {
  if (column.record.left >= frame.left + frame.width) {
    return undefined;
  }

  const controlsLeft = Math.min(column.record.left, ...zoomRects.map((rect) => rect.left));

  return 2 * (controlsLeft - CONTROL_GAP - (frame.left + frame.width / 2));
}
