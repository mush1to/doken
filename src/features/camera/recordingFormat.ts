import type { Constraint } from 'react-native-vision-camera';
import type { PreviewParams } from '../../shared/types/navigation';

type RecordingResolution = {
  width: number;
  height: number;
};

export type RecordingFpsRange = {
  min: number;
  max: number;
};

export type RecordingFormat = {
  width: number;
  height: number;
  fpsRanges: readonly RecordingFpsRange[];
};

type RecordingFormatPlan = {
  targetResolution: RecordingResolution;
  constraints: Constraint[];
  requestedFps: number;
};

type ResolvedRecordingFormat = RecordingResolution & {
  fps: number;
};

type RecordingFinishInput = {
  filePath: string;
  startedAt: number;
  durationMs: number;
  comment: string;
  resolution: RecordingResolution | undefined;
  fps: number | undefined;
};

const RECORDING_FALLBACK_RESOLUTION: RecordingResolution = {
  width: 1920,
  height: 1080,
};

const RECORDING_FPS_PRIORITY = [60, 30];

const TARGET_ASPECT_RATIO = 16 / 9;

const ASPECT_RATIO_TOLERANCE = 0.02;

export const RECORDING_MAX_DURATION_SECONDS = 5;

export function formatRecordingTimer(elapsedMs: number, unlimited = false): string {
  const elapsed = Math.max(elapsedMs, 0);
  const clampedMs = unlimited ? elapsed : Math.min(elapsed, RECORDING_MAX_DURATION_SECONDS * 1000);
  const seconds = (clampedMs / 1000).toFixed(1);

  const limit = unlimited ? '∞' : `${RECORDING_MAX_DURATION_SECONDS.toFixed(1)}s`;

  return `${seconds}s / ${limit}`;
}

function supportsFps(format: RecordingFormat, fps: number): boolean {
  return format.fpsRanges.some((range) => fps >= range.min && fps <= range.max);
}

function aspectRatioDistance(format: RecordingFormat): number {
  const short = Math.min(format.width, format.height);
  const long = Math.max(format.width, format.height);

  if (short <= 0) {
    return Number.POSITIVE_INFINITY;
  }

  const ratio = long / short;
  const difference = Math.abs(ratio - TARGET_ASPECT_RATIO) / TARGET_ASPECT_RATIO;

  return difference <= ASPECT_RATIO_TOLERANCE ? 0 : difference;
}

function compareFormats(left: RecordingFormat, right: RecordingFormat): number {
  const aspectDifference = aspectRatioDistance(left) - aspectRatioDistance(right);

  if (aspectDifference !== 0) {
    return aspectDifference;
  }

  const pixelDifference = left.width * left.height - right.width * right.height;

  if (pixelDifference !== 0) {
    return -pixelDifference;
  }

  if (left.width !== right.width) {
    return -left.width;
  }

  return right.height - left.height;
}

function selectRecordingFormat(
  formats: readonly RecordingFormat[],
): (RecordingResolution & { fps: number }) | undefined {
  const validFormats = formats.filter(
    (format) =>
      Number.isFinite(format.width) &&
      Number.isFinite(format.height) &&
      format.width > 0 &&
      format.height > 0,
  );

  for (const fps of RECORDING_FPS_PRIORITY) {
    const candidates = validFormats.filter((format) => supportsFps(format, fps));

    if (candidates.length === 0) {
      continue;
    }

    const selected = candidates.reduce((best, candidate) =>
      compareFormats(candidate, best) < 0 ? candidate : best,
    );

    return { width: selected.width, height: selected.height, fps };
  }

  return undefined;
}

export function createRecordingFormatPlan(
  formats: readonly RecordingFormat[],
): RecordingFormatPlan {
  const selected = selectRecordingFormat(formats);

  if (selected === undefined) {
    return {
      targetResolution: { ...RECORDING_FALLBACK_RESOLUTION },
      constraints: [],
      requestedFps: 0,
    };
  }

  return {
    targetResolution: { width: selected.width, height: selected.height },
    constraints: [{ fps: selected.fps }],
    requestedFps: selected.fps,
  };
}

function resolveRecordingFormat(
  plan: RecordingFormatPlan,
  resolved: { resolution?: RecordingResolution; fps?: number },
): ResolvedRecordingFormat {
  return {
    width: resolved.resolution?.width ?? plan.targetResolution.width,
    height: resolved.resolution?.height ?? plan.targetResolution.height,
    fps: resolved.fps ?? plan.requestedFps,
  };
}

export function createPreviewParams(
  plan: RecordingFormatPlan,
  input: RecordingFinishInput,
): PreviewParams {
  const format = resolveRecordingFormat(plan, {
    resolution: input.resolution,
    fps: input.fps,
  });

  return {
    uri: input.filePath.startsWith('file://') ? input.filePath : `file://${input.filePath}`,
    startedAt: input.startedAt,
    durationMs: input.durationMs,
    comment: input.comment,
    width: format.width,
    height: format.height,
    fps: format.fps,
  };
}
