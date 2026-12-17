import { getTextOverlayScale } from '../camera/textOverlayLayout';

export type FrameSize = {
  width: number;
  height: number;
};

type SizeLike =
  | {
      width?: unknown;
      height?: unknown;
    }
  | null
  | undefined;

export function readFiniteSize(size: SizeLike): FrameSize | null {
  if (size === null || size === undefined) {
    return null;
  }

  const { width, height } = size;

  if (typeof width !== 'number' || typeof height !== 'number') {
    return null;
  }

  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return null;
  }

  if (width <= 0 || height <= 0) {
    return null;
  }

  return { width, height };
}

export function getContainedVideoFrame(
  layout: FrameSize,
  naturalSize: FrameSize | null,
): FrameSize {
  const container = readFiniteSize(layout);
  const video = readFiniteSize(naturalSize);

  if (container === null || video === null) {
    return layout;
  }

  const scale = Math.min(container.width / video.width, container.height / video.height);

  return {
    width: video.width * scale,
    height: video.height * scale,
  };
}

export function getOverlayFrameScale(frame: FrameSize): number {
  return getTextOverlayScale(frame.width, frame.height);
}
