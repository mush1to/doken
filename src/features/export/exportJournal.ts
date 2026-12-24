import type { ExportRequest, ExportRunRequest } from './exportTypes';
import type { ExportRunProgress } from './exportRunState';
import { emptyExportProgress } from './exportRunState';
import type { TextOverlaySettings } from '../../shared/types/settings';
import {
  DEFAULT_TEXT_OVERLAY_SETTINGS,
  normalizeTextOverlaySettings,
} from '../../shared/settingsRules';

export const EXPORT_JOURNAL_VERSION = 2;

type ExportJournalRecord = {
  version: number;
  jobId: string;
  request: ExportRunRequest;
  startedAt: number;
  progress: ExportRunProgress;
};

type ExportJournalStorage = {
  read: () => string | undefined;
  write: (value: string) => void;
  clear: () => void;
};

export type ExportJournal = {
  read: () => ExportJournalRecord | null;
  write: (record: ExportJournalRecord) => void;
  clear: () => void;
};

function serializeExportJournal(record: ExportJournalRecord): string {
  return JSON.stringify(record);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseClipIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }

  const ids: string[] = [];

  for (const entry of value) {
    if (typeof entry !== 'string' || entry.length === 0) {
      return null;
    }

    ids.push(entry);
  }

  return ids;
}

function parseSelection(value: unknown): ExportRequest | null {
  if (!isRecord(value)) {
    return null;
  }

  const clipIds = parseClipIds(value.clipIds);
  const dayId = typeof value.dayId === 'string' ? value.dayId : '';
  const resolution = isRecord(value.resolution) ? value.resolution : null;
  const frameRate = isRecord(value.frameRate) ? value.frameRate : null;

  if (clipIds === null || dayId.length === 0 || resolution === null || frameRate === null) {
    return null;
  }

  const width = readFiniteNumber(resolution.width);
  const height = readFiniteNumber(resolution.height);
  const fps = readFiniteNumber(frameRate.fps);
  const clipCount = readFiniteNumber(value.clipCount);
  const totalDurationMs = readFiniteNumber(value.totalDurationMs);

  if (width === null || height === null || fps === null || width <= 0 || height <= 0 || fps <= 0) {
    return null;
  }

  if (typeof resolution.choice !== 'string' || typeof frameRate.choice !== 'string') {
    return null;
  }

  return {
    dayId,
    clipIds,
    clipCount: clipCount === null ? clipIds.length : clipCount,
    totalDurationMs: totalDurationMs === null ? 0 : totalDurationMs,
    resolution: {
      choice: resolution.choice as ExportRequest['resolution']['choice'],
      width,
      height,
    },
    frameRate: {
      choice: frameRate.choice as ExportRequest['frameRate']['choice'],
      fps,
    },
  };
}

function parseOverlay(value: unknown): TextOverlaySettings {
  if (!isRecord(value)) {
    return { ...DEFAULT_TEXT_OVERLAY_SETTINGS };
  }

  return normalizeTextOverlaySettings(
    {
      timeFont: typeof value.timeFont === 'string' ? value.timeFont : undefined,
      timeFontSize: readFiniteNumber(value.timeFontSize) ?? undefined,
      commentFont: typeof value.commentFont === 'string' ? value.commentFont : undefined,
      commentFontSize: readFiniteNumber(value.commentFontSize) ?? undefined,
      textGap: readFiniteNumber(value.textGap) ?? undefined,
    },
    DEFAULT_TEXT_OVERLAY_SETTINGS,
  );
}

function parseRequest(value: unknown): ExportRunRequest | null {
  if (!isRecord(value)) {
    return null;
  }

  const selection = parseSelection(value.selection);

  if (selection === null) {
    return null;
  }

  return {
    selection,
    overlay: parseOverlay(value.overlay),
    simpleTime: value.simpleTime === true,
  };
}

function parseProgress(value: unknown, clipCount: number): ExportRunProgress {
  if (!isRecord(value)) {
    return emptyExportProgress(clipCount);
  }

  const percent = readFiniteNumber(value.percent);
  const clipIndex = readFiniteNumber(value.clipIndex);
  const storedCount = readFiniteNumber(value.clipCount);
  const total = storedCount === null || storedCount <= 0 ? Math.max(1, clipCount) : storedCount;
  const safePercent = percent === null ? 0 : Math.max(0, Math.min(100, percent));
  const safeIndex = clipIndex === null ? 0 : Math.max(0, Math.min(total - 1, clipIndex));

  return { percent: safePercent, clipIndex: safeIndex, clipCount: total };
}

function parseExportJournal(raw: string | undefined): ExportJournalRecord | null {
  if (raw === undefined || raw.length === 0) {
    return null;
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isRecord(parsed) || parsed.version !== EXPORT_JOURNAL_VERSION) {
    return null;
  }

  const request = parseRequest(parsed.request);
  const startedAt = readFiniteNumber(parsed.startedAt);
  const jobId = typeof parsed.jobId === 'string' ? parsed.jobId : '';

  if (request === null || startedAt === null) {
    return null;
  }

  return {
    version: EXPORT_JOURNAL_VERSION,
    jobId,
    request,
    startedAt,
    progress: parseProgress(parsed.progress, request.selection.clipCount),
  };
}

export function createExportJournal(storage: ExportJournalStorage): ExportJournal {
  return {
    read() {
      return parseExportJournal(storage.read());
    },
    write(record) {
      storage.write(serializeExportJournal(record));
    },
    clear() {
      storage.clear();
    },
  };
}
