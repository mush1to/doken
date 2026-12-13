import type { Constraint } from 'react-native-vision-camera';
import type { PreviewParams } from '../types/navigation';

export type RecordingResolution = {
  width: number;
  height: number;
};

export type RecordingFormatPlan = {
  targetResolution: RecordingResolution;
  constraints: Constraint[];
  requestedFps: number;
};

export type ResolvedRecordingFormat = RecordingResolution & {
  fps: number;
};

export type RecordingFinishInput = {
  filePath: string;
  startedAt: number;
  durationMs: number;
  comment: string;
  resolution: RecordingResolution | undefined;
  fps: number | undefined;
};

export const RECORDING_TARGET_RESOLUTION: RecordingResolution = {
  width: 1920,
  height: 1080,
};

export const RECORDING_FPS_PRIORITY = [60, 30];

export const RECORDING_MAX_DURATION_SECONDS = 5;

export function formatRecordingTimer(elapsedMs: number, unlimited = false): string {
  const elapsed = Math.max(elapsedMs, 0);
  const clampedMs = unlimited
    ? elapsed
    : Math.min(elapsed, RECORDING_MAX_DURATION_SECONDS * 1000);
  const seconds = (clampedMs / 1000).toFixed(1);

  return unlimited ? `${seconds}s` : `${seconds}s / ${RECORDING_MAX_DURATION_SECONDS.toFixed(1)}s`;
}

export function createRecordingFormatPlan(
  supportsFps: (fps: number) => boolean,
): RecordingFormatPlan {
  const fps = RECORDING_FPS_PRIORITY.find((candidate) => supportsFps(candidate));

  return {
    targetResolution: { ...RECORDING_TARGET_RESOLUTION },
    constraints: fps === undefined ? [] : [{ fps }],
    requestedFps: fps ?? 0,
  };
}

export function resolveRecordingFormat(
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
