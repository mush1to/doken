import type {
  ExportRequest,
  ExportRunRequest,
  ExportRunSuccess,
  ClipFormatMap,
  ClipFormat,
} from './exportTypes';
import { isUsableClipFormat, toExportRunSuccess } from './exportTypes';
import type { Recording } from '../../shared/db/daysRepository';
import type { TextOverlaySettings } from '../../shared/types/settings';
import type {
  ExportClipInput,
  ExportProgressEvent,
  ExportRequestInput,
  ExportResultEvent,
} from 'doken-export';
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
import { ensureDirectory, resolveDocumentPath } from '../../shared/storage/files';
import { listRecordingsAround, readClipFormatsFor, resolveRecordingPath } from './exportData';
import { formatExportClock } from './exportCopy';
import { toExportFrameRate } from './exportNative';
import { EXPORTS_DIR_NAME, resolveExportsDirectory } from './exportLeftovers';
import { EXPORT_REASON_CODES } from './exportFailureCopy';
import { startExport as startNativeExport } from 'doken-export';

const EXPORT_FILE_SUFFIX = '.mp4';

export type ExportProgress = ExportProgressEvent;

export type ExportOutcome =
  | ({ ok: true } & ExportRunSuccess)
  | {
      ok: false;
      reason: string;
    };

type ExportClipSource = {
  recording: Recording;
  path: string;
};

type ExportPaths = {
  outputPath: string;
};

function buildExportFileName(dayId: string, startedAt: number): string {
  return `${dayId}-${startedAt}${EXPORT_FILE_SUFFIX}`;
}

function buildExportPaths(dayId: string, startedAt: number): ExportPaths {
  return {
    outputPath: resolveDocumentPath(EXPORTS_DIR_NAME, buildExportFileName(dayId, startedAt)),
  };
}

export function buildExportJobId(dayId: string, clipIds: readonly string[], nowMs: number): string {
  return `${dayId}-${nowMs}-${clipIds.length}`;
}

function findFirstUsableFormat(
  request: ExportRequest,
  formats: ClipFormatMap,
): ClipFormat | undefined {
  return request.clipIds.map((id) => formats[id]).find(isUsableFormat);
}

function resolveFirstUsableFormat(
  request: ExportRequest,
  formats: ClipFormatMap,
): ClipFormat | undefined {
  if (request.resolution.choice !== 'original' && request.frameRate.choice !== 'original') {
    return undefined;
  }

  return findFirstUsableFormat(request, formats);
}

function resolveExportDimensions(
  request: ExportRequest,
  first: ClipFormat | undefined,
): { width: number; height: number } {
  if (request.resolution.choice !== 'original' || first === undefined) {
    return { width: request.resolution.width, height: request.resolution.height };
  }

  return { width: first.width, height: first.height };
}

function resolveExportFrameRate(request: ExportRequest, first: ClipFormat | undefined): number {
  if (request.frameRate.choice !== 'original' || first === undefined) {
    return toExportFrameRate(request.frameRate.fps);
  }

  return toExportFrameRate(first.fps);
}

function buildExportSources(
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

function buildExportClips(
  sources: readonly ExportClipSource[],
  simpleTime: boolean,
): ExportClipInput[] {
  return sources.map((source) => ({
    path: source.path,
    timeLabel: formatExportClock(formatClipClock(source.recording.startedAt), simpleTime),
    comment: source.recording.comment.trim() === '' ? '' : source.recording.comment,
    isMuted: source.recording.isMuted,
  }));
}

function buildNativeExportRequest(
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
    clips,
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

function toExportOutcome(event: ExportResultEvent): ExportOutcome {
  if (!event.ok) {
    return { ok: false, reason: event.reason };
  }

  return { ok: true, ...toExportRunSuccess(event) };
}

type ExportStartOptions = {
  jobId: string;
  onNativeSubmit: () => void;
};

export async function startExport(
  runRequest: ExportRunRequest,
  options: ExportStartOptions,
): Promise<ExportOutcome> {
  const { selection: request, overlay, simpleTime } = runRequest;
  const { jobId } = options;

  let sources: ExportClipSource[];
  let formats: ClipFormatMap;

  try {
    const recordings = await listRecordingsAround(request.dayId);

    sources = buildExportSources(request, recordings, resolveRecordingPath);
    formats = await readClipFormatsFor(
      sources.map((source) => ({ id: source.recording.id, path: source.path })),
    );
  } catch {
    return { ok: false, reason: EXPORT_REASON_CODES.clipUnavailable };
  }

  const [first] = sources;
  const firstFormat = resolveFirstUsableFormat(request, formats);
  const dimensions = resolveExportDimensions(request, firstFormat);
  const fps = resolveExportFrameRate(request, firstFormat);

  if (dimensions.width <= 0 || dimensions.height <= 0 || fps <= 0) {
    return { ok: false, reason: EXPORT_REASON_CODES.invalidFormat };
  }

  const paths = buildExportPaths(request.dayId, first.recording.startedAt);

  await ensureDirectory(resolveExportsDirectory());

  const clips = buildExportClips(sources, simpleTime);
  const nativeRequest = buildNativeExportRequest(jobId, dimensions, fps, clips, overlay, paths);
  const pending = startNativeExport(nativeRequest);

  options.onNativeSubmit();

  const event = await pending;

  return toExportOutcome(event);
}
