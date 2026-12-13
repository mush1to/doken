import type { PreviewParams } from '../types/navigation';
import { getLocalDayId } from '../db/dates';
import { formatDayLabel } from '../utils/dayLabel';
import { formatClock, formatDurationClock, formatFrameRate } from '../utils/format';

export type PreviewClipDetail = {
  label: string;
  value: string;
};

const UNKNOWN = '不明';

export function formatClipDateTime(startedAt: number): string {
  if (!Number.isFinite(startedAt)) {
    return UNKNOWN;
  }

  const date = new Date(startedAt);

  if (Number.isNaN(date.getTime())) {
    return UNKNOWN;
  }

  return `${formatDayLabel(getLocalDayId(date))} ${formatClock(date)}`;
}

export function formatClipDuration(durationMs: number): string {
  return formatDurationClock(durationMs, UNKNOWN, 'round', false);
}

export function formatPreviewClipFormat(width: number, height: number, fps: number): string {
  const hasResolution =
    Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
  const resolution = hasResolution ? `${width}×${height}` : '解像度不明';
  const frameRate = Number.isFinite(fps) && fps > 0 ? formatFrameRate(fps) : 'fps不明';

  return `${resolution} / ${frameRate}`;
}

export function describePreviewClip(params: PreviewParams): PreviewClipDetail[] {
  return [
    { label: '日時', value: formatClipDateTime(params.startedAt) },
    { label: '長さ', value: formatClipDuration(params.durationMs) },
    {
      label: '解像度・fps',
      value: formatPreviewClipFormat(params.width, params.height, params.fps),
    },
  ];
}
