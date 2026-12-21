export function clampSeekTime(time: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(time)) {
    return 0;
  }

  return Math.min(Math.max(time, 0), duration);
}

export function getSeekRatio(time: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) {
    return 0;
  }

  return clampSeekTime(time, duration) / duration;
}

export function getSeekTimeAt(position: number, trackWidth: number, duration: number): number {
  if (!Number.isFinite(trackWidth) || trackWidth <= 0) {
    return 0;
  }

  return clampSeekTime((position / trackWidth) * duration, duration);
}
