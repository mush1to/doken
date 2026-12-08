import type { PreviewParams } from '../types/navigation';
import { splitDurationMs } from '../utils/duration';

export type PreviewClipDetail = {
  label: string;
  value: string;
};

const UNKNOWN = '不明';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatClipDateTime(startedAt: number): string {
  if (!Number.isFinite(startedAt)) {
    return UNKNOWN;
  }

  const date = new Date(startedAt);

  if (Number.isNaN(date.getTime())) {
    return UNKNOWN;
  }

  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const clock = `${pad(date.getHours())}:${pad(date.getMinutes())}`;

  return `${year}/${month}/${day} ${clock}`;
}

export function formatClipDuration(durationMs: number): string {
  const duration = splitDurationMs(durationMs);

  if (duration === null) {
    return UNKNOWN;
  }

  return `${duration.minutes}:${pad(duration.seconds)}`;
}

export function formatClipFormat(width: number, height: number, fps: number): string {
  const hasResolution = Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
  const resolution = hasResolution ? `${width}×${height}` : '解像度不明';
  const frameRate = Number.isFinite(fps) && fps > 0 ? `${Math.round(fps * 100) / 100}fps` : 'fps不明';

  return `${resolution} / ${frameRate}`;
}

export function describePreviewClip(params: PreviewParams): PreviewClipDetail[] {
  return [
    { label: '日時', value: formatClipDateTime(params.startedAt) },
    { label: '長さ', value: formatClipDuration(params.durationMs) },
    {
      label: '解像度・fps',
      value: formatClipFormat(params.width, params.height, params.fps),
    },
  ];
}
