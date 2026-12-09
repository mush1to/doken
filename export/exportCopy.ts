import type { ClipFormat, ExportRequest } from './exportTypes';
import { splitDurationMs } from '../utils/duration';

export const EXPORT_EMPTY_SELECTION_NOTICE = 'クリップを1件以上選ぶと書き出せます';

export const EXPORT_EMPTY_DAY_NOTICE = 'この日の録画はありません';

export function formatFrameRate(fps: number): string {
  return `${Math.round(fps * 100) / 100}fps`;
}

export function formatClipFormat(format: ClipFormat | null): string {
  if (format === null) {
    return '解像度・fps 不明';
  }

  return `${format.width}×${format.height} / ${formatFrameRate(format.fps)}`;
}

export function formatExportDuration(durationMs: number): string {
  const duration = splitDurationMs(durationMs);

  if (duration === null) {
    return '00:00';
  }

  return `${String(duration.minutes).padStart(2, '0')}:${String(duration.seconds).padStart(2, '0')}`;
}

export function describeResolutionChoice(request: ExportRequest): string {
  if (request.resolution.choice !== 'original') {
    return request.resolution.choice;
  }

  return request.resolution.width > 0
    ? `オリジナル（${request.resolution.width}×${request.resolution.height}）`
    : 'オリジナル';
}

export function describeFrameRateChoice(request: ExportRequest): string {
  if (request.frameRate.choice !== 'original') {
    return request.frameRate.choice;
  }

  return request.frameRate.fps > 0
    ? `オリジナル（${formatFrameRate(request.frameRate.fps)}）`
    : 'オリジナル';
}

export function buildExportConfirmMessage(request: ExportRequest): string {
  return `${request.clipCount}件・${formatExportDuration(
    request.totalDurationMs,
  )}のクリップを ${describeResolutionChoice(request)} / ${describeFrameRateChoice(
    request,
  )} で1本に結合します。`;
}
