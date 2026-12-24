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

type ControlRects = Record<string, PreviewFrame>;

export type CameraControlPlacement = 'aboveRecord' | 'belowRecord' | 'zoom';

export type CameraControlDefinition = {
  key: string;
  placement: CameraControlPlacement;
};

type RecordColumnLayout = {
  besideFrame: boolean;
  record: PreviewFrame;
  rects: ControlRects;
};

export type CameraControlLayout<T extends CameraControlDefinition> = {
  column: RecordColumnLayout | null;
  controls: (T & { rect: PreviewFrame })[];
};

export const CONTROLS_EDGE_OFFSET = 16;
export const RECORD_BUTTON_SIZE = 84;
export const SQUARE_BUTTON_SIZE = 44;
export const COLUMN_SQUARE_MIN_SIZE = 36;
export const COLUMN_EDGE_MARGIN = 8;
export const CONTROL_GAP = 10;
export const RECORD_BAND_DEPTH = CONTROLS_EDGE_OFFSET * 2 + RECORD_BUTTON_SIZE;
const PREVIEW_CONTROL_GRID_COLUMNS = 3;

const NO_BANDS: PreviewBands = { top: 0, right: 0, bottom: 0, left: 0 };
const RECORD_BUTTON_MIN_SIZE = 48;
const COLUMN_SQUARE_RATIO = 0.8;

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

function layoutPreviewControls(
  frame: PreviewFrame,
  keys: readonly string[],
  rightLimit = frame.left + frame.width,
): ControlRects {
  const count = keys.length;
  const columns = frame.height >= stackLength(count) ? 1 : PREVIEW_CONTROL_GRID_COLUMNS;
  const rows = Math.ceil(count / columns);
  const width = stackLength(Math.min(columns, count));
  const height = stackLength(rows);
  const left = Math.min(frame.left + frame.width, rightLimit) - CONTROLS_EDGE_OFFSET - width;
  const top = frame.top + Math.max((frame.height - height) / 2, 0);
  const pitch = SQUARE_BUTTON_SIZE + CONTROL_GAP;

  return Object.fromEntries(
    keys.map((key, index) => [
      key,
      {
        left: left + (index % columns) * pitch,
        top: top + Math.floor(index / columns) * pitch,
        width: SQUARE_BUTTON_SIZE,
        height: SQUARE_BUTTON_SIZE,
      },
    ]),
  );
}

function getPreferredColumnSquareSize(recordSize: number): number {
  return Math.max(SQUARE_BUTTON_SIZE, Math.round(recordSize * COLUMN_SQUARE_RATIO));
}

function getReachFromRecordCenter(recordSize: number, squareCount: number): number {
  return recordSize / 2 + squareCount * (getPreferredColumnSquareSize(recordSize) + CONTROL_GAP);
}

function shrinkRecordSizeToReach(
  recordSize: number,
  squareCount: number,
  availableReach: number,
): number {
  let size = recordSize;

  while (
    size > RECORD_BUTTON_MIN_SIZE &&
    getReachFromRecordCenter(size, squareCount) > availableReach
  ) {
    size -= 1;
  }

  return size;
}

function shrinkColumnSquareSizeToEdgeMargin(
  recordSize: number,
  squareCount: number,
  availableReach: number,
): number {
  const squaresReach = availableReach - COLUMN_EDGE_MARGIN - recordSize / 2;
  const fittingSize = Math.floor(squaresReach / squareCount - CONTROL_GAP);

  return Math.min(
    getPreferredColumnSquareSize(recordSize),
    Math.max(fittingSize, COLUMN_SQUARE_MIN_SIZE),
  );
}

function layoutRecordColumn(
  screen: Size,
  insets: Insets,
  frame: PreviewFrame,
  aboveKeys: readonly string[],
  belowKeys: readonly string[],
): RecordColumnLayout {
  const longerSideCount = Math.max(aboveKeys.length, belowKeys.length);
  const frameRight = frame.left + frame.width;
  const safeRight = screen.width - insets.right;
  const bandButtonWidth = safeRight - frameRight - CONTROLS_EDGE_OFFSET * 2;
  const besideFrame = bandButtonWidth >= RECORD_BUTTON_MIN_SIZE;
  const availableHeight = screen.height - insets.top - insets.bottom;
  const availableReach = availableHeight / 2;
  const recordSize = shrinkRecordSizeToReach(
    besideFrame ? Math.round(Math.min(bandButtonWidth, RECORD_BUTTON_SIZE)) : RECORD_BUTTON_SIZE,
    longerSideCount,
    availableReach,
  );
  const squareSize = shrinkColumnSquareSizeToEdgeMargin(
    recordSize,
    longerSideCount,
    availableReach,
  );
  const centerX = besideFrame
    ? (frameRight + safeRight) / 2
    : safeRight - CONTROLS_EDGE_OFFSET - recordSize / 2;
  const squarePitch = squareSize + CONTROL_GAP;
  const recordTop = insets.top + (availableHeight - recordSize) / 2;
  const aboveTop = recordTop - squarePitch * aboveKeys.length;
  const belowTop = recordTop + recordSize + CONTROL_GAP;
  const rectAt = (size: number, rectTop: number): PreviewFrame => ({
    left: centerX - size / 2,
    top: rectTop,
    width: size,
    height: size,
  });

  return {
    besideFrame,
    record: rectAt(recordSize, recordTop),
    rects: Object.fromEntries([
      ...aboveKeys.map((key, index) => [key, rectAt(squareSize, aboveTop + squarePitch * index)]),
      ...belowKeys.map((key, index) => [key, rectAt(squareSize, belowTop + squarePitch * index)]),
    ]),
  };
}

export function layoutCameraControls<T extends CameraControlDefinition>(
  screen: Size,
  insets: Insets,
  frame: PreviewFrame,
  definitions: readonly T[],
): CameraControlLayout<T> {
  const attachRects = (rects: ControlRects) =>
    definitions.map((definition) => ({ ...definition, rect: rects[definition.key] }));

  if (!isLandscapeScreen(screen)) {
    const keys = definitions.map(({ key }) => key);

    return { column: null, controls: attachRects(layoutPreviewControls(frame, keys)) };
  }

  const keysAt = (placement: CameraControlPlacement) =>
    definitions
      .filter((definition) => definition.placement === placement)
      .map((definition) => definition.key);
  const column = layoutRecordColumn(
    screen,
    insets,
    frame,
    keysAt('aboveRecord'),
    keysAt('belowRecord'),
  );
  const zoomRects = layoutPreviewControls(frame, keysAt('zoom'), column.record.left);

  return { column, controls: attachRects({ ...column.rects, ...zoomRects }) };
}

export function getLandscapeOverlayOffset(
  screen: Size,
  insets: Insets,
  frame: PreviewFrame,
): { left: number; bottom: number } {
  const frameBottom = frame.top + frame.height;
  const visibleLeft = Math.max(insets.left, frame.left);
  const visibleBottom = Math.min(screen.height - insets.bottom, frameBottom);

  return {
    left: visibleLeft - frame.left + CONTROLS_EDGE_OFFSET,
    bottom: frameBottom - visibleBottom + CONTROLS_EDGE_OFFSET,
  };
}

export function getErrorChipMaxWidth<T extends CameraControlDefinition>(
  frame: PreviewFrame,
  { column, controls }: CameraControlLayout<T>,
): number | undefined {
  if (column === null || column.besideFrame) {
    return undefined;
  }

  const controlsLeft = Math.min(column.record.left, ...controls.map(({ rect }) => rect.left));

  return 2 * (controlsLeft - CONTROL_GAP - (frame.left + frame.width / 2));
}
