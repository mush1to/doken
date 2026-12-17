import type { DurationRounding } from './duration';
import { splitDurationMs } from './duration';

export function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatClock(date: Date): string {
  return `${padTwo(date.getHours())}:${padTwo(date.getMinutes())}`;
}

export function formatFrameRate(fps: number): string {
  return `${Math.round(fps * 100) / 100}fps`;
}

export function formatDurationClock(
  durationMs: number,
  fallback: string,
  rounding: DurationRounding,
  padMinutes = true,
): string {
  const duration = splitDurationMs(durationMs, rounding);

  if (duration === null) {
    return fallback;
  }

  const minutesText = padMinutes ? padTwo(duration.minutes) : String(duration.minutes);

  return `${minutesText}:${padTwo(duration.seconds)}`;
}
