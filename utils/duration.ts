export type DurationParts = {
  minutes: number;
  seconds: number;
};

export function splitDurationMs(durationMs: number): DurationParts | null {
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    return null;
  }

  const totalSeconds = Math.round(durationMs / 1000);

  return {
    minutes: Math.floor(totalSeconds / 60),
    seconds: totalSeconds % 60,
  };
}
