type Size = {
  width: number;
  height: number;
};

export type PreviewBands = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type PreviewFrame = {
  left: number;
  top: number;
  width: number;
  height: number;
};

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

function centerBetween(length: number, size: number, start: number, end: number): number {
  const centered = (length - size) / 2;

  return Math.max(start, Math.min(centered, length - end - size));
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
    left: centerBetween(screen.width, width, bands.left, bands.right),
    top: centerBetween(screen.height, height, bands.top, bands.bottom),
    width,
    height,
  };
}
