import type { CameraDevice } from 'react-native-vision-camera';
import { readErrorMessage } from '../utils/errors';

export type ZoomBounds = {
  min: number;
  max: number;
};

export type ZoomFailureKind = 'cancelled' | 'range' | 'unknown';

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
export const ZOOM_PRESETS = [1, 2, 3];

const ZOOM_RANGE_MESSAGE = /range/i;
const ZOOM_CANCELLED_MESSAGE = /cancel|not active|closed/i;

function readDeviceZoomBound(value: number | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }

  return value;
}

export function getZoomBounds(
  device: Pick<CameraDevice, 'minZoom' | 'maxZoom'> | undefined,
): ZoomBounds {
  const deviceMin = readDeviceZoomBound(device?.minZoom);
  const deviceMax = readDeviceZoomBound(device?.maxZoom);
  const min = Math.max(ZOOM_MIN, deviceMin ?? ZOOM_MIN);
  const max = Math.min(ZOOM_MAX, deviceMax ?? ZOOM_MAX);

  if (min <= max) {
    return { min, max };
  }

  return { min: ZOOM_MIN, max: ZOOM_MIN };
}

export function clampZoom(zoom: number, bounds: ZoomBounds): number {
  return Math.max(bounds.min, Math.min(bounds.max, zoom));
}

export function readZoomTarget(zoom: number, bounds: ZoomBounds): number | null {
  const { min, max } = bounds;

  if (!Number.isFinite(zoom) || !Number.isFinite(min) || !Number.isFinite(max)) {
    return null;
  }

  if (min <= 0 || max <= 0 || min > max) {
    return null;
  }

  const target = clampZoom(zoom, bounds);

  return Number.isFinite(target) && target > 0 ? target : null;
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

export function classifyZoomFailure(error: unknown): ZoomFailureKind {
  const message = readErrorMessage(error);

  if (ZOOM_RANGE_MESSAGE.test(message)) {
    return 'range';
  }

  if (ZOOM_CANCELLED_MESSAGE.test(message)) {
    return 'cancelled';
  }

  return 'unknown';
}
