import type { ClipFormat, SelectionClip } from './exportTypes';

export type ClipMix = {
  resolutionMixed: boolean;
  frameRateMixed: boolean;
  unknownFormatCount: number;
  resolutions: { width: number; height: number; count: number }[];
  frameRates: { fps: number; count: number }[];
  resolutionLabel: string;
  frameRateLabel: string;
};

export type SelectionSummary = {
  selectedCount: number;
  totalDurationMs: number;
  resolutionBreakdown: { label: string; count: number }[];
  resolutionBreakdownLabel: string;
  unknownFormatCount: number;
};

const UNKNOWN_RESOLUTION_LABEL = '解像度不明';
const UNKNOWN_FRAME_RATE_LABEL = 'fps不明';
const EMPTY_BREAKDOWN_LABEL = '—';

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

export function isValidClipFormat(format: ClipFormat | null): format is ClipFormat {
  if (format === null) {
    return false;
  }

  return (
    isPositiveFinite(format.width) &&
    isPositiveFinite(format.height) &&
    isPositiveFinite(format.fps)
  );
}

function formatFrameRate(fps: number): string {
  return `${Math.round(fps * 100) / 100}fps`;
}

export function compareClips(left: SelectionClip, right: SelectionClip): number {
  if (left.startedAt !== right.startedAt) {
    return left.startedAt - right.startedAt;
  }

  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

export function dedupeClipsById(clips: readonly SelectionClip[]): SelectionClip[] {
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

export function sortClipsByStartedAt(clips: readonly SelectionClip[]): SelectionClip[] {
  const sorted: SelectionClip[] = [];

  for (const clip of clips) {
    let index = sorted.length;

    while (index > 0 && compareClips(sorted[index - 1], clip) > 0) {
      index -= 1;
    }

    sorted.splice(index, 0, clip);
  }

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

export function clearSelection(): string[] {
  return [];
}

export function isAllSelected(
  clips: readonly SelectionClip[],
  selectedIds: readonly string[],
): boolean {
  const total = normalizeClips(clips).length;
  const selected = normalizeSelectedIds(selectedIds, clips).length;

  return selected > 0 && selected === total;
}

export function describeClipMix(clips: readonly SelectionClip[]): ClipMix {
  const resolutionCounts = new Map<string, { width: number; height: number; count: number }>();
  const frameRateCounts = new Map<number, number>();
  let unknownFormatCount = 0;

  for (const clip of clips) {
    if (!isValidClipFormat(clip.format)) {
      unknownFormatCount += 1;
      continue;
    }

    const key = `${clip.format.width}x${clip.format.height}`;
    const current = resolutionCounts.get(key);

    resolutionCounts.set(key, {
      width: clip.format.width,
      height: clip.format.height,
      count: (current?.count ?? 0) + 1,
    });

    frameRateCounts.set(clip.format.fps, (frameRateCounts.get(clip.format.fps) ?? 0) + 1);
  }

  const resolutions = [...resolutionCounts.values()];
  const frameRates: { fps: number; count: number }[] = [];

  for (const [fps, count] of frameRateCounts) {
    let index = frameRates.length;

    while (index > 0 && frameRates[index - 1].fps > fps) {
      index -= 1;
    }

    frameRates.splice(index, 0, { fps, count });
  }

  return {
    resolutionMixed: resolutions.length > 1 || unknownFormatCount > 0,
    frameRateMixed: frameRates.length > 1 || unknownFormatCount > 0,
    unknownFormatCount,
    resolutions,
    frameRates,
    resolutionLabel:
      resolutions.length === 0
        ? UNKNOWN_RESOLUTION_LABEL
        : resolutions.map((item) => `${item.width}×${item.height}`).join(' / '),
    frameRateLabel:
      frameRates.length === 0
        ? UNKNOWN_FRAME_RATE_LABEL
        : frameRates.map((item) => formatFrameRate(item.fps)).join(' / '),
  };
}

export function summarizeSelection(
  clips: readonly SelectionClip[],
  selectedIds: readonly string[],
): SelectionSummary {
  const selected = resolveSelectedClips(clips, selectedIds);
  const mix = describeClipMix(selected);
  const breakdown = mix.resolutions.map((item) => ({
    label: `${item.width}×${item.height}`,
    count: item.count,
  }));

  if (mix.unknownFormatCount > 0) {
    breakdown.push({ label: UNKNOWN_RESOLUTION_LABEL, count: mix.unknownFormatCount });
  }

  return {
    selectedCount: selected.length,
    totalDurationMs: selected.reduce((total, clip) => total + clip.durationMs, 0),
    resolutionBreakdown: breakdown,
    resolutionBreakdownLabel:
      breakdown.length === 0
        ? EMPTY_BREAKDOWN_LABEL
        : breakdown.map((item) => `${item.label} ×${item.count}`).join(' / '),
    unknownFormatCount: mix.unknownFormatCount,
  };
}
