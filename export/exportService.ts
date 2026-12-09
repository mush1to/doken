import type { ExportRequest } from './exportTypes';
import type { ClipFormat } from './exportTypes';
import type { Recording } from '../db/daysRepository';
import type { TextOverlaySettings } from '../types/settings';
import type {
  ExportClipInput,
  ExportProgressEvent,
  ExportResultEvent,
  ExportRequestInput,
} from '../modules/doken-export/src/NativeDokenExport';
import { formatClipClock } from '../dayDetail/dayDetailClips';
import { getTextOverlaySettings } from '../storage/settings';
import { ensureDirectory, resolveDocumentPath } from '../storage/files';
import { listRecordings } from '../db/daysRepository';
import { readClipFormat as readRecordingClipFormat, resolveRecordingPath } from './exportData';
import { startExport as startNativeExport, subscribeExportProgress } from 'doken-export';

export const EXPORTS_DIR_NAME = 'exports';

export const EXPORT_PARTIAL_SUFFIX = '.mp4.part';

export type ExportProgress = {
  jobId: string;
  percent: number;
  clipIndex: number;
  clipCount: number;
};

export type ExportOutcome =
  | {
      ok: true;
      jobId: string;
      outputPath: string;
      width: number;
      height: number;
      fps: number;
      frameCount: number;
      resolutionFallback: string | null;
      encoderFallback: string | null;
    }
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
  partialPath: string;
  intermediatePath: string;
};

export type ExportFormatMap = Readonly<Record<string, ClipFormat | null>>;

export type ExportServiceDeps = {
  readSettings: () => TextOverlaySettings;
  loadRecordings: (dayId: string) => Promise<readonly Recording[]>;
  resolvePath: (fileName: string) => string | null;
  readFormats: (recordings: readonly Recording[]) => Promise<ExportFormatMap>;
  ensureDir: (path: string) => Promise<void>;
  buildPaths: (dayId: string, startedAt: number) => ExportPaths;
  startNative: (request: ExportRequestInput) => Promise<ExportResultEvent>;
  now: () => number;
};

export function buildExportFileName(dayId: string, startedAt: number): string {
  return `${dayId}-${startedAt}.mp4`;
}

export function buildExportPaths(dayId: string, startedAt: number): ExportPaths {
  const fileName = buildExportFileName(dayId, startedAt);

  return {
    outputPath: resolveDocumentPath(EXPORTS_DIR_NAME, fileName),
    partialPath: resolveDocumentPath(EXPORTS_DIR_NAME, fileName + '.part'),
    intermediatePath: resolveDocumentPath(EXPORTS_DIR_NAME, fileName + '.encoded.mp4'),
  };
}

export function buildExportJobId(dayId: string, clipIds: readonly string[], nowMs: number): string {
  return `${dayId}-${nowMs}-${clipIds.length}`;
}

export function resolveExportDimensions(
  request: ExportRequest,
  formats: ExportFormatMap,
): { width: number; height: number } {
  if (request.resolution.choice !== 'original') {
    return { width: request.resolution.width, height: request.resolution.height };
  }

  const first = request.clipIds.map((id) => formats[id]).find(isUsableFormat);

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
    return request.frameRate.fps;
  }

  const first = request.clipIds.map((id) => formats[id]).find(isUsableFormat);

  if (first === undefined || first === null) {
    return request.frameRate.fps;
  }

  return Math.round(first.fps);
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
  }));
}

export function buildNativeExportRequest(
  request: ExportRequest,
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
    partialPath: paths.partialPath,
    intermediatePath: paths.intermediatePath,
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
    },
  };
}

function isUsableFormat(format: ClipFormat | null | undefined): format is ClipFormat {
  if (format === null || format === undefined) {
    return false;
  }

  return format.width > 0 && format.height > 0 && format.fps > 0;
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

async function readFormatsFor(recordings: readonly Recording[]): Promise<ExportFormatMap> {
  const entries = await Promise.all(
    recordings.map(async (recording) => {
      const format = await readRecordingClipFormat(recording);

      return [recording.id, format] as const;
    }),
  );

  return Object.fromEntries(entries);
}

const defaultDeps: ExportServiceDeps = {
  readSettings: getTextOverlaySettings,
  loadRecordings: listRecordings,
  resolvePath: resolveRecordingPath,
  readFormats: readFormatsFor,
  ensureDir: ensureDirectory,
  buildPaths: buildExportPaths,
  startNative: startNativeExport,
  now: () => Date.now(),
};

export async function startExport(
  request: ExportRequest,
  deps: ExportServiceDeps = defaultDeps,
): Promise<ExportOutcome> {
  const jobId = buildExportJobId(request.dayId, request.clipIds, deps.now());

  if (request.clipIds.length === 0) {
    return { ok: false, jobId, reason: 'no-clips' };
  }

  let sources: ExportClipSource[];
  let formats: ExportFormatMap;

  try {
    const recordings = await deps.loadRecordings(request.dayId);

    sources = buildExportSources(request, recordings, deps.resolvePath);
    formats = await deps.readFormats(recordings);
  } catch {
    return { ok: false, jobId, reason: 'clip-unavailable' };
  }

  const [first] = sources;
  const dimensions = resolveExportDimensions(request, formats);
  const fps = resolveExportFrameRate(request, formats);

  if (dimensions.width <= 0 || dimensions.height <= 0 || fps <= 0) {
    return { ok: false, jobId, reason: 'invalid-format' };
  }

  const paths = deps.buildPaths(request.dayId, first.recording.startedAt);
  const overlay = deps.readSettings();

  await deps.ensureDir(resolveDocumentPath(EXPORTS_DIR_NAME));

  const clips = buildExportClips(sources);
  const nativeRequest = buildNativeExportRequest(
    request,
    jobId,
    dimensions,
    fps,
    clips,
    overlay,
    paths,
  );
  const event = await deps.startNative(nativeRequest);

  return toExportOutcome(event, jobId);
}
