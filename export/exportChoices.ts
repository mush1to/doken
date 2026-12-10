import type {
  ExportRequest,
  FrameRateChoice,
  ResolutionChoice,
  SelectionClip,
} from './exportTypes';
import {
  DEFAULT_FRAME_RATE,
  DEFAULT_RESOLUTION,
  FIXED_FRAME_RATES,
  FIXED_RESOLUTIONS,
  FRAME_RATE_OPTIONS,
  RESOLUTION_OPTIONS,
} from './exportTypes';
import type { ClipMix } from './exportSelection';
import { describeClipMix, resolveSelectedClips, totalSelectedDurationMs } from './exportSelection';

export type ChoiceOption<T extends string> = {
  key: T;
  label: string;
  disabled: boolean;
  reason: string | null;
};

export type ExportChoiceState = {
  selectionCount: number;
  resolutionMixed: boolean;
  frameRateMixed: boolean;
  originalDisabled: boolean;
  originalReason: string | null;
  resolutionOptions: ChoiceOption<ResolutionChoice>[];
  frameRateOptions: ChoiceOption<FrameRateChoice>[];
};

export type ExportFormatDraft = {
  resolution: ResolutionChoice;
  frameRate: FrameRateChoice;
};

const MIXED_ORIGINAL_REASON = '選択したクリップで解像度またはフレームレートが混在しているため選べません';

const UNKNOWN_FORMAT_REASON = '解像度とフレームレートを取得できないクリップがあるため選べません';

const EMPTY_SELECTION_REASON = 'クリップを選ぶと選べます';

export function describeOriginalUnavailable(
  mix: ClipMix,
  selectionCount: number,
): string | null {
  if (selectionCount === 0) {
    return EMPTY_SELECTION_REASON;
  }

  if (mix.unknownFormatCount > 0) {
    return UNKNOWN_FORMAT_REASON;
  }

  return mix.resolutionMixed || mix.frameRateMixed ? MIXED_ORIGINAL_REASON : null;
}

function buildChoiceOptions<T extends string>(
  options: readonly { key: T; label: string }[],
  reason: string | null,
): ChoiceOption<T>[] {
  return options.map((option) => ({
    key: option.key,
    label: option.label,
    disabled: option.key === 'original' && reason !== null,
    reason: option.key === 'original' ? reason : null,
  }));
}

export function buildResolutionOptions(reason: string | null): ChoiceOption<ResolutionChoice>[] {
  return buildChoiceOptions(RESOLUTION_OPTIONS, reason);
}

export function buildFrameRateOptions(reason: string | null): ChoiceOption<FrameRateChoice>[] {
  return buildChoiceOptions(FRAME_RATE_OPTIONS, reason);
}

export function describeExportChoices(
  clips: readonly SelectionClip[],
  selectedIds: readonly string[],
): ExportChoiceState {
  const selected = resolveSelectedClips(clips, selectedIds);
  const mix = describeClipMix(selected);
  const originalReason = describeOriginalUnavailable(mix, selected.length);

  return {
    selectionCount: selected.length,
    resolutionMixed: mix.resolutionMixed,
    frameRateMixed: mix.frameRateMixed,
    originalDisabled: originalReason !== null,
    originalReason,
    resolutionOptions: buildResolutionOptions(originalReason),
    frameRateOptions: buildFrameRateOptions(originalReason),
  };
}

function isOptionSelectable<T extends string>(
  options: readonly ChoiceOption<T>[],
  key: T,
): boolean {
  return options.some((option) => option.key === key && !option.disabled);
}

export function reconcileFormatDraft(
  draft: ExportFormatDraft,
  clips: readonly SelectionClip[],
  selectedIds: readonly string[],
): ExportFormatDraft {
  const choices = describeExportChoices(clips, selectedIds);
  const resolution = isOptionSelectable(choices.resolutionOptions, draft.resolution)
    ? draft.resolution
    : DEFAULT_RESOLUTION;
  const frameRate = isOptionSelectable(choices.frameRateOptions, draft.frameRate)
    ? draft.frameRate
    : DEFAULT_FRAME_RATE;

  return { resolution, frameRate };
}

export function selectFormatChoice(
  draft: ExportFormatDraft,
  field: 'resolution' | 'frameRate',
  key: ResolutionChoice | FrameRateChoice,
  clips: readonly SelectionClip[],
  selectedIds: readonly string[],
): ExportFormatDraft {
  const choices = describeExportChoices(clips, selectedIds);
  const options = field === 'resolution' ? choices.resolutionOptions : choices.frameRateOptions;

  if (!isOptionSelectable(options, key as ResolutionChoice & FrameRateChoice)) {
    return draft;
  }

  return field === 'resolution'
    ? { ...draft, resolution: key as ResolutionChoice }
    : { ...draft, frameRate: key as FrameRateChoice };
}

export function buildExportRequest(
  dayId: string,
  clips: readonly SelectionClip[],
  selectedIds: readonly string[],
  draft: ExportFormatDraft,
): ExportRequest | null {
  const selected = resolveSelectedClips(clips, selectedIds);

  if (selected.length === 0) {
    return null;
  }

  const [first] = selected;
  const format = reconcileFormatDraft(draft, clips, selectedIds);
  const original = first.format;
  const fixedResolution = format.resolution === 'original' ? null : FIXED_RESOLUTIONS[format.resolution];
  const fixedFrameRate = format.frameRate === 'original' ? null : FIXED_FRAME_RATES[format.frameRate];

  return {
    dayId,
    clipIds: selected.map((clip) => clip.id),
    clipCount: selected.length,
    totalDurationMs: totalSelectedDurationMs(selected),
    resolution: {
      choice: format.resolution,
      width: fixedResolution?.width ?? original?.width ?? 0,
      height: fixedResolution?.height ?? original?.height ?? 0,
    },
    frameRate: {
      choice: format.frameRate,
      fps: fixedFrameRate ?? original?.fps ?? 0,
    },
  };
}

export function canStartExport(request: ExportRequest | null): boolean {
  if (request === null) {
    return false;
  }

  return (
    request.clipCount > 0 &&
    request.resolution.width > 0 &&
    request.resolution.height > 0 &&
    request.frameRate.fps > 0
  );
}
