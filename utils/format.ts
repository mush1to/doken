import { splitDurationMs } from './duration';

export function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatHourMinute(date: Date): string {
  return `${padTwo(date.getHours())}:${padTwo(date.getMinutes())}`;
}

export function formatFrameRateValue(fps: number): string {
  return `${Math.round(fps * 100) / 100}fps`;
}

export type DurationRounding = 'round' | 'floor';

export function formatDurationClock(
  durationMs: number,
  rounding: DurationRounding,
  fallback: string,
): string {
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    return fallback;
  }

  const totalSeconds =
    rounding === 'round'
      ? Math.round(durationMs / 1000)
      : Math.floor(durationMs / 1000);

  return `${padTwo(Math.floor(totalSeconds / 60))}:${padTwo(totalSeconds % 60)}`;
}

export function formatDurationShort(durationMs: number, fallback: string): string {
  const duration = splitDurationMs(durationMs);

  if (duration === null) {
    return fallback;
  }

  return `${duration.minutes}:${padTwo(duration.seconds)}`;
}
