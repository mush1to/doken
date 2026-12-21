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

export const CONTROLS_EDGE_OFFSET = 16;
export const RECORD_BUTTON_SIZE = 84;
export const SQUARE_BUTTON_SIZE = 44;
export const CONTROL_GAP = 10;
export const RECORD_BAND_DEPTH = CONTROLS_EDGE_OFFSET * 2 + RECORD_BUTTON_SIZE;
export const PREVIEW_FRAME_BORDER_WIDTH = 3;
export const PREVIEW_CONTROL_GRID_COLUMNS = 3;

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
    ? {
        top: insets.top,
        right: insets.right + RECORD_BAND_DEPTH,
        bottom: insets.bottom,
        left: insets.left + CONTROLS_EDGE_OFFSET,
      }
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

export function layoutPreviewControls(frame: PreviewFrame, count: number): PreviewControlLayout {
  const innerTop = frame.top + PREVIEW_FRAME_BORDER_WIDTH;
  const innerBottom = frame.top + frame.height - PREVIEW_FRAME_BORDER_WIDTH;
  const columns = innerBottom - innerTop >= stackLength(count) ? 1 : PREVIEW_CONTROL_GRID_COLUMNS;
  const rows = Math.ceil(count / columns);
  const width = stackLength(Math.min(columns, count));
  const height = stackLength(rows);
  const left = frame.left + frame.width - CONTROLS_EDGE_OFFSET - width;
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
