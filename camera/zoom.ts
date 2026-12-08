import type { CameraDevice } from 'react-native-vision-camera';

export type ZoomBounds = {
  min: number;
  max: number;
};

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
export const ZOOM_PRESETS = [1, 2, 3];

export function getZoomBounds(
  device: Pick<CameraDevice, 'minZoom' | 'maxZoom'> | undefined,
): ZoomBounds {
  const deviceMin = device === undefined ? ZOOM_MIN : device.minZoom;
  const deviceMax = device === undefined ? ZOOM_MAX : device.maxZoom;
  const min = Math.max(ZOOM_MIN, deviceMin);
  const max = Math.min(ZOOM_MAX, deviceMax);

  if (min <= max) {
    return { min, max };
  }

  const fallback = Math.min(Math.max(ZOOM_MIN, deviceMin), deviceMax);

  return { min: fallback, max: fallback };
}

export function clampZoom(zoom: number, bounds: ZoomBounds): number {
  return Math.max(bounds.min, Math.min(bounds.max, zoom));
}

export function roundZoom(zoom: number): number {
  return Math.round(zoom * 10) / 10;
}

export function formatZoomValue(zoom: number): string {
  return `${roundZoom(zoom).toFixed(1)}x`;
}

export function getPinchZoom(
  baseZoom: number,
  baseDistance: number,
  distance: number,
  bounds: ZoomBounds,
): number {
  if (!Number.isFinite(baseDistance) || baseDistance <= 0 || !Number.isFinite(distance)) {
    return clampZoom(baseZoom, bounds);
  }

  return clampZoom(baseZoom * (distance / baseDistance), bounds);
}
