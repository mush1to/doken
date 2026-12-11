import type { ExportRequest, ExportRunRequest, ExportRunSuccess, ClipFormatMap, ClipFormat } from './exportTypes';
import { isUsableClipFormat } from './exportTypes';
import type { Recording } from '../db/daysRepository';
import type { TextOverlaySettings } from '../types/settings';
import type {
  ExportClipInput,
  ExportProgressEvent,
  ExportRequestInput,
  ExportResultEvent,
} from '../modules/doken-export/src/NativeDokenExport';
import {
  TEXT_OVERLAY_BASE_HEIGHT,
  TEXT_OVERLAY_BASE_WIDTH,
  TEXT_OVERLAY_COMPACT_HEIGHT,
  TEXT_OVERLAY_COMPACT_MAX_FONT_SIZE,
  TEXT_OVERLAY_COMPACT_WIDTH,
  TEXT_OVERLAY_LINE_HEIGHT_RATIO,
  TEXT_OVERLAY_SHADOW_OFFSET,
  TEXT_OVERLAY_SHADOW_RADIUS,
} from '../camera/textOverlayLayout';
import { formatClipClock } from '../dayDetail/dayDetailClips';
import { ensureDirectory, resolveDocumentPath } from '../storage/files';
import { listRecordings } from '../db/daysRepository';
import { readClipFormatsFor, resolveRecordingPath } from './exportData';
import { toExportFrameRate } from './exportNative';
import { EXPORTS_DIR_NAME, resolveExportsDirectory } from './exportLeftovers';
import { EXPORT_REASON_CODES } from './exportFailureCopy';
import { startExport as startNativeExport, subscribeExportProgress } from 'doken-export';

export const EXPORT_FILE_SUFFIX = '.mp4';

export type ExportProgress = ExportProgressEvent;

export type ExportOutcome =
  | ({ ok: true; jobId: string } & ExportRunSuccess)
  | {
      ok: false;
      jobId: string;
      reason: string;
    };

export type ExportClipSource = {
  recording: Recording;
  path: string;
};

export type ExportPaths = {
  outputPath: string;
};

export type ExportFormatMap = ClipFormatMap;

export type ExportServiceDeps = {
  loadRecordings: (dayId: string) => Promise<readonly Recording[]>;
  resolvePath: (fileName: string) => string | null;
  readFormats: (recordings: readonly Recording[]) => Promise<ExportFormatMap>;
  ensureDir: (path: string) => Promise<void>;
  buildPaths: (dayId: string, startedAt: number) => ExportPaths;
  startNative: (request: ExportRequestInput) => Promise<ExportResultEvent>;
};

export function buildExportFileName(dayId: string, startedAt: number): string {
  return `${dayId}-${startedAt}${EXPORT_FILE_SUFFIX}`;
}

export function buildExportPaths(dayId: string, startedAt: number): ExportPaths {
  return {
    outputPath: resolveDocumentPath(EXPORTS_DIR_NAME, buildExportFileName(dayId, startedAt)),
  };
}

export function buildExportJobId(dayId: string, clipIds: readonly string[], nowMs: number): string {
  return `${dayId}-${nowMs}-${clipIds.length}`;
}

function findFirstUsableFormat(
  request: ExportRequest,
  formats: ExportFormatMap,
): ClipFormat | null | undefined {
  return request.clipIds.map((id) => formats[id]).find(isUsableFormat);
}

export function resolveExportDimensions(
  request: ExportRequest,
  formats: ExportFormatMap,
): { width: number; height: number } {
  if (request.resolution.choice !== 'original') {
    return { width: request.resolution.width, height: request.resolution.height };
  }

  const first = findFirstUsableFormat(request, formats);

  if (first === undefined || first === null) {
    return { width: request.resolution.width, height: request.resolution.height };
  }

  return { width: first.width, height: first.height };
}

export function resolveExportFrameRate(
  request: ExportRequest,
  formats: ExportFormatMap,
): number {
  if (request.frameRate.choice !== 'original') {
    return toExportFrameRate(request.frameRate.fps);
  }

  const first = findFirstUsableFormat(request, formats);

  if (first === undefined || first === null) {
    return toExportFrameRate(request.frameRate.fps);
  }

  return toExportFrameRate(first.fps);
}

export function buildExportSources(
  request: ExportRequest,
  recordings: readonly Recording[],
  resolvePath: (fileName: string) => string | null,
): ExportClipSource[] {
  return request.clipIds.map((clipId) => {
    const recording = recordings.find((candidate) => candidate.id === clipId);

    if (recording === undefined) {
      throw new Error(`The clip ${clipId} is not available.`);
    }

    const path = resolvePath(recording.fileName);

    if (path === null) {
      throw new Error(`The clip ${clipId} has no readable path.`);
    }

    return { recording, path };
  });
}

export function buildExportClips(sources: readonly ExportClipSource[]): ExportClipInput[] {
  return sources.map((source) => ({
    path: source.path,
    timeLabel: formatClipClock(source.recording.startedAt),
    comment: source.recording.comment,
    isMuted: source.recording.isMuted,
  }));
}

export function buildNativeExportRequest(
  jobId: string,
  dimensions: { width: number; height: number },
  fps: number,
  clips: readonly ExportClipInput[],
  overlay: TextOverlaySettings,
  paths: ExportPaths,
): ExportRequestInput {
  return {
    jobId,
    outputPath: paths.outputPath,
    width: dimensions.width,
    height: dimensions.height,
    fps,
    clips: clips.map((clip) => ({ ...clip })),
    overlay: {
      timeFont: overlay.timeFont,
      timeFontSize: overlay.timeFontSize,
      commentFont: overlay.commentFont,
      commentFontSize: overlay.commentFontSize,
      textGap: overlay.textGap,
      layout: {
        baseWidth: TEXT_OVERLAY_BASE_WIDTH,
        baseHeight: TEXT_OVERLAY_BASE_HEIGHT,
        compactMaxFontSize: TEXT_OVERLAY_COMPACT_MAX_FONT_SIZE,
        compactWidth: TEXT_OVERLAY_COMPACT_WIDTH,
        compactHeight: TEXT_OVERLAY_COMPACT_HEIGHT,
        shadowOffset: TEXT_OVERLAY_SHADOW_OFFSET,
        shadowRadius: TEXT_OVERLAY_SHADOW_RADIUS,
        lineHeightRatio: TEXT_OVERLAY_LINE_HEIGHT_RATIO,
      },
    },
  };
}

function isUsableFormat(format: ClipFormat | null | undefined): format is ClipFormat {
  return isUsableClipFormat(format, 'positive');
}

export function toExportOutcome(event: ExportResultEvent, jobId: string): ExportOutcome {
  if (!event.ok) {
    return { ok: false, jobId, reason: event.reason };
  }

  return {
    ok: true,
    jobId,
    outputPath: event.outputPath,
    width: event.width,
    height: event.height,
    fps: event.fps,
    frameCount: event.frameCount,
    resolutionFallback: event.resolutionFallback.length === 0 ? null : event.resolutionFallback,
    encoderFallback: event.encoderFallback.length === 0 ? null : event.encoderFallback,
  };
}

export function subscribeProgress(handler: (progress: ExportProgress) => void): {
  remove: () => void;
} {
  return subscribeExportProgress((event: ExportProgressEvent) => {
    handler({
      jobId: event.jobId,
      percent: event.percent,
      clipIndex: event.clipIndex,
      clipCount: event.clipCount,
    });
  });
}

const defaultDeps: ExportServiceDeps = {
  loadRecordings: listRecordings,
  resolvePath: resolveRecordingPath,
  readFormats: readClipFormatsFor,
  ensureDir: ensureDirectory,
  buildPaths: buildExportPaths,
  startNative: startNativeExport,
};

export type ExportStartOptions = {
  jobId: string;
  onNativeSubmit: () => void;
};

export async function startExport(
  runRequest: ExportRunRequest,
  options: ExportStartOptions,
  deps: ExportServiceDeps = defaultDeps,
): Promise<ExportOutcome> {
  const { selection: request, overlay } = runRequest;
  const { jobId } = options;

  if (request.clipIds.length === 0) {
    return { ok: false, jobId, reason: EXPORT_REASON_CODES.noClips };
  }

  let sources: ExportClipSource[];
  let formats: ExportFormatMap;

  try {
    const recordings = await deps.loadRecordings(request.dayId);

    sources = buildExportSources(request, recordings, deps.resolvePath);
    formats = await deps.readFormats(sources.map((source) => source.recording));
  } catch {
    return { ok: false, jobId, reason: EXPORT_REASON_CODES.clipUnavailable };
  }

  const [first] = sources;
  const dimensions = resolveExportDimensions(request, formats);
  const fps = resolveExportFrameRate(request, formats);

  if (dimensions.width <= 0 || dimensions.height <= 0 || fps <= 0) {
    return { ok: false, jobId, reason: EXPORT_REASON_CODES.invalidFormat };
  }

  const paths = deps.buildPaths(request.dayId, first.recording.startedAt);

  await deps.ensureDir(resolveExportsDirectory());

  const clips = buildExportClips(sources);
  const nativeRequest = buildNativeExportRequest(
    jobId,
    dimensions,
    fps,
    clips,
    overlay,
    paths,
  );
  const pending = deps.startNative(nativeRequest);

  options.onNativeSubmit();

  const event = await pending;

  return toExportOutcome(event, jobId);
}
