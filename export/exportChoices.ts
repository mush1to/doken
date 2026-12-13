import type {
  ExportRequest,
  FrameRateChoice,
  ResolutionChoice,
  SelectionClip,
} from './exportTypes';
import {
  FALLBACK_FRAME_RATE,
  FALLBACK_RESOLUTION,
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
};

export type ExportChoiceState = {
  selectionCount: number;
  resolutionMixed: boolean;
  frameRateMixed: boolean;
  originalDisabled: boolean;
  resolutionOptions: ChoiceOption<ResolutionChoice>[];
  frameRateOptions: ChoiceOption<FrameRateChoice>[];
};

export type ExportFormatDraft = {
  resolution: ResolutionChoice;
  frameRate: FrameRateChoice;
};

export function isOriginalUnavailable(mix: ClipMix, selectionCount: number): boolean {
  return (
    selectionCount === 0 || mix.unknownFormatCount > 0 || mix.resolutionMixed || mix.frameRateMixed
  );
}

function buildChoiceOptions<T extends string>(
  options: readonly { key: T; label: string }[],
  originalDisabled: boolean,
): ChoiceOption<T>[] {
  return options.map((option) => ({
    key: option.key,
    label: option.label,
    disabled: option.key === 'original' && originalDisabled,
  }));
}

export function buildResolutionOptions(
  originalDisabled: boolean,
): ChoiceOption<ResolutionChoice>[] {
  return buildChoiceOptions(RESOLUTION_OPTIONS, originalDisabled);
}

export function buildFrameRateOptions(originalDisabled: boolean): ChoiceOption<FrameRateChoice>[] {
  return buildChoiceOptions(FRAME_RATE_OPTIONS, originalDisabled);
}

export function describeSelectedChoices(selected: readonly SelectionClip[]): ExportChoiceState {
  const mix = describeClipMix(selected);
  const originalDisabled = isOriginalUnavailable(mix, selected.length);

  return {
    selectionCount: selected.length,
    resolutionMixed: mix.resolutionMixed,
    frameRateMixed: mix.frameRateMixed,
    originalDisabled,
    resolutionOptions: buildResolutionOptions(originalDisabled),
    frameRateOptions: buildFrameRateOptions(originalDisabled),
  };
}

export function describeExportChoices(
  clips: readonly SelectionClip[],
  selectedIds: readonly string[],
): ExportChoiceState {
  return describeSelectedChoices(resolveSelectedClips(clips, selectedIds));
}

function isOptionSelectable<T extends string>(
  options: readonly ChoiceOption<T>[],
  key: T,
): boolean {
  return options.some((option) => option.key === key && !option.disabled);
}

export function reconcileFormatDraftWithChoices(
  draft: ExportFormatDraft,
  choices: ExportChoiceState,
): ExportFormatDraft {
  const resolution = isOptionSelectable(choices.resolutionOptions, draft.resolution)
    ? draft.resolution
    : FALLBACK_RESOLUTION;
  const frameRate = isOptionSelectable(choices.frameRateOptions, draft.frameRate)
    ? draft.frameRate
    : FALLBACK_FRAME_RATE;

  return { resolution, frameRate };
}

export function reconcileFormatDraft(
  draft: ExportFormatDraft,
  clips: readonly SelectionClip[],
  selectedIds: readonly string[],
): ExportFormatDraft {
  return reconcileFormatDraftWithChoices(draft, describeExportChoices(clips, selectedIds));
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

export function buildExportRequestFromSelection(
  dayId: string,
  selected: readonly SelectionClip[],
  format: ExportFormatDraft,
): ExportRequest | null {
  if (selected.length === 0) {
    return null;
  }

  const [first] = selected;
  const original = first.format;
  const fixedResolution =
    format.resolution === 'original' ? null : FIXED_RESOLUTIONS[format.resolution];
  const fixedFrameRate =
    format.frameRate === 'original' ? null : FIXED_FRAME_RATES[format.frameRate];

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

  return buildExportRequestFromSelection(
    dayId,
    selected,
    reconcileFormatDraft(draft, clips, selectedIds),
  );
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
