import type { ExportRequest } from './exportTypes';
import { formatDurationClock, formatFrameRate } from '../../shared/utils/format';

export const EXPORT_EMPTY_SELECTION_NOTICE = 'クリップを1件以上選ぶと書き出せます';

export const EXPORT_EMPTY_DAY_NOTICE = 'この日の録画はありません';

export function formatExportDuration(durationMs: number): string {
  return formatDurationClock(durationMs, '00:00', 'round');
}

export function formatExportClock(clock: string, simpleTime: boolean): string {
  return simpleTime ? clock.replace(/^(\d{2}):\d{2}$/, '$1:00') : clock;
}

function describeResolutionChoice(request: ExportRequest): string {
  if (request.resolution.choice !== 'original') {
    return request.resolution.choice;
  }

  return request.resolution.width > 0
    ? `オリジナル（${request.resolution.width}×${request.resolution.height}）`
    : 'オリジナル';
}

function describeFrameRateChoice(request: ExportRequest): string {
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
