import type { TextOverlaySettings } from '../types/settings';

export type ClipFormat = {
  width: number;
  height: number;
  fps: number;
};

export type SelectionClip = {
  id: string;
  startedAt: number;
  durationMs: number;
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

export const DEFAULT_RESOLUTION: ResolutionChoice = '1080p';

export const DEFAULT_FRAME_RATE: FrameRateChoice = '30fps';
