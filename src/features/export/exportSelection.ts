import type { ClipFormat, SelectionClip } from './exportTypes';
import { isUsableClipFormat } from './exportTypes';

export type ClipMix = {
  resolutionMixed: boolean;
  frameRateMixed: boolean;
  unknownFormatCount: number;
};

export type SelectionSummary = {
  selectedCount: number;
  totalDurationMs: number;
};

function isValidClipFormat(format: ClipFormat | null): format is ClipFormat {
  return isUsableClipFormat(format, 'finite');
}

function compareClips(left: SelectionClip, right: SelectionClip): number {
  if (left.startedAt !== right.startedAt) {
    return left.startedAt - right.startedAt;
  }

  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

export function totalSelectedDurationMs(clips: readonly SelectionClip[]): number {
  return clips.reduce((total, clip) => total + clip.durationMs, 0);
}

function dedupeClipsById(clips: readonly SelectionClip[]): SelectionClip[] {
  const seen = new Set<string>();
  const unique: SelectionClip[] = [];

  for (const clip of clips) {
    if (clip.id.length === 0 || seen.has(clip.id)) {
      continue;
    }

    seen.add(clip.id);
    unique.push(clip);
  }

  return unique;
}

function sortClipsByStartedAt(clips: readonly SelectionClip[]): SelectionClip[] {
  const sorted = [...clips];

  sorted.sort(compareClips);

  return sorted;
}

export function normalizeClips(clips: readonly SelectionClip[]): SelectionClip[] {
  return sortClipsByStartedAt(dedupeClipsById(clips));
}

export function normalizeSelectedIds(
  selectedIds: readonly string[],
  clips: readonly SelectionClip[],
): string[] {
  const requested = new Set(selectedIds);
  const normalized: string[] = [];

  for (const clip of normalizeClips(clips)) {
    if (requested.has(clip.id)) {
      normalized.push(clip.id);
    }
  }

  return normalized;
}

export function resolveSelectedClips(
  clips: readonly SelectionClip[],
  selectedIds: readonly string[],
): SelectionClip[] {
  const requested = new Set(selectedIds);

  return normalizeClips(clips).filter((clip) => requested.has(clip.id));
}

export function toggleClipSelection(
  selectedIds: readonly string[],
  clipId: string,
  clips: readonly SelectionClip[],
): string[] {
  const available = new Set(normalizeClips(clips).map((clip) => clip.id));

  if (!available.has(clipId)) {
    return normalizeSelectedIds(selectedIds, clips);
  }

  const requested = new Set(selectedIds);

  if (requested.has(clipId)) {
    requested.delete(clipId);
  } else {
    requested.add(clipId);
  }

  return normalizeSelectedIds([...requested], clips);
}

export function selectAllClips(clips: readonly SelectionClip[]): string[] {
  return normalizeClips(clips).map((clip) => clip.id);
}

export function describeClipMix(clips: readonly SelectionClip[]): ClipMix {
  const resolutions = new Set<string>();
  const frameRates = new Set<number>();
  let unknownFormatCount = 0;

  for (const clip of clips) {
    if (!isValidClipFormat(clip.format)) {
      unknownFormatCount += 1;
      continue;
    }

    resolutions.add(`${clip.format.width}x${clip.format.height}`);
    frameRates.add(clip.format.fps);
  }

  return {
    resolutionMixed: resolutions.size > 1 || unknownFormatCount > 0,
    frameRateMixed: frameRates.size > 1 || unknownFormatCount > 0,
    unknownFormatCount,
  };
}

export function summarizeSelectedClips(selected: readonly SelectionClip[]): SelectionSummary {
  return {
    selectedCount: selected.length,
    totalDurationMs: totalSelectedDurationMs(selected),
  };
}
