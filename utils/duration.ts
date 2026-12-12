export type DurationParts = {
  minutes: number;
  seconds: number;
};

export type DurationRounding = 'round' | 'floor';

export function splitDurationMs(
  durationMs: number,
  rounding: DurationRounding = 'round',
): DurationParts | null {
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    return null;
  }

  const totalSeconds =
    rounding === 'floor' ? Math.floor(durationMs / 1000) : Math.round(durationMs / 1000);

  return {
    minutes: Math.floor(totalSeconds / 60),
    seconds: totalSeconds % 60,
  };
}
