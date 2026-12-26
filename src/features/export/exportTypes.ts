import type { TextOverlaySettings } from '../../shared/types/settings';
import type { ExportProgressEvent } from 'doken-export';
import type { SaveFileStatus } from '../../../modules/doken-save/src';

export type ExportSaveOutcome =
  | { phase: Extract<SaveFileStatus, 'saved'>; fileName: string }
  | { phase: Extract<SaveFileStatus, 'cancelled'>; message: string }
  | { phase: Extract<SaveFileStatus, 'failed'>; message: string };

export type ExportSaveState = { phase: 'idle' } | { phase: 'saving' } | ExportSaveOutcome;

export type ExportRunProgress = Omit<ExportProgressEvent, 'jobId'>;

export type ExportRunSuccess = {
  outputPath: string;
  width: number;
  height: number;
  fps: number;
  frameCount: number;
};

export type ClipFormat = {
  width: number;
  height: number;
  fps: number;
};

export function toExportRunSuccess(source: ExportRunSuccess): ExportRunSuccess {
  return {
    outputPath: source.outputPath,
    width: source.width,
    height: source.height,
    fps: source.fps,
    frameCount: source.frameCount,
  };
}

export function toExportFrameRate(fps: number): number {
  return Math.max(1, Math.round(fps));
}

export type ClipFormatMap = Readonly<Record<string, ClipFormat | null>>;

type ClipFormatValidity = 'non-positive' | 'positive' | 'finite';

export function isUsableClipFormat(
  format:
    | { readonly width: number; readonly height: number; readonly fps: number }
    | null
    | undefined,
  validity: ClipFormatValidity,
): boolean {
  if (format === null || format === undefined) {
    return false;
  }

  const usable = (value: number): boolean => {
    if (validity === 'finite') {
      return Number.isFinite(value) && value > 0;
    }

    return validity === 'positive' ? value > 0 : !(value <= 0);
  };

  return usable(format.width) && usable(format.height) && usable(format.fps);
}

export type SelectionClip = {
  id: string;
  dayId: string;
  startedAt: number;
  durationMs: number;
  isMuted: boolean;
  format: ClipFormat | null;
};

export type TargetDayOffset = 'previous' | 'today' | 'next';

export type ResolutionChoice = '720p' | '1080p' | 'original';

export type FrameRateChoice = '30fps' | '60fps' | 'original';

export type ExportRequest = {
  dayId: string;
  clipIds: string[];
  clipCount: number;
  totalDurationMs: number;
  resolution: {
    choice: ResolutionChoice;
    width: number;
    height: number;
  };
  frameRate: {
    choice: FrameRateChoice;
    fps: number;
  };
};

export type ExportRunRequest = {
  selection: ExportRequest;
  overlay: TextOverlaySettings;
  simpleTime: boolean;
};

export const FIXED_RESOLUTIONS: Readonly<
  Record<'720p' | '1080p', { width: number; height: number }>
> = {
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
};

export const FIXED_FRAME_RATES: Readonly<Record<'30fps' | '60fps', number>> = {
  '30fps': 30,
  '60fps': 60,
};

export const RESOLUTION_OPTIONS: readonly { key: ResolutionChoice; label: string }[] = [
  { key: '720p', label: '720p' },
  { key: '1080p', label: '1080p' },
  { key: 'original', label: 'オリジナル' },
];

export const FRAME_RATE_OPTIONS: readonly { key: FrameRateChoice; label: string }[] = [
  { key: '30fps', label: '30fps' },
  { key: '60fps', label: '60fps' },
  { key: 'original', label: 'オリジナル' },
];

export const INITIAL_RESOLUTION: ResolutionChoice = 'original';

export const INITIAL_FRAME_RATE: FrameRateChoice = 'original';

export const FALLBACK_RESOLUTION: ResolutionChoice = '1080p';

export const FALLBACK_FRAME_RATE: FrameRateChoice = '30fps';
