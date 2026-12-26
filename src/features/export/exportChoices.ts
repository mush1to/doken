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
import type { ClipMix, SelectionSummary } from './exportSelection';
import { describeClipMix, resolveSelectedClips, summarizeSelectedClips } from './exportSelection';

export type ChoiceOption<T extends string> = {
  key: T;
  label: string;
  disabled: boolean;
};

export type ExportChoiceState = {
  resolutionOptions: ChoiceOption<ResolutionChoice>[];
  frameRateOptions: ChoiceOption<FrameRateChoice>[];
};

export type ExportFormatDraft = {
  resolution: ResolutionChoice;
  frameRate: FrameRateChoice;
};

export type ExportSelectionResolution = {
  selected: SelectionClip[];
  choiceState: ExportChoiceState;
  effectiveFormat: ExportFormatDraft;
};

function isOriginalUnavailable(mix: ClipMix, selectionCount: number): boolean {
  return (
    selectionCount === 0 || mix.unknownFormatCount > 0 || mix.resolutionMixed || mix.frameRateMixed
  );
}

type ChoiceAvailability = {
  allDisabled: boolean;
  originalDisabled: boolean;
};

function buildChoiceOptions<T extends string>(
  options: readonly { key: T; label: string }[],
  availability: ChoiceAvailability,
): ChoiceOption<T>[] {
  return options.map((option) => ({
    key: option.key,
    label: option.label,
    disabled:
      availability.allDisabled || (option.key === 'original' && availability.originalDisabled),
  }));
}

export function describeSelectedChoices(selected: readonly SelectionClip[]): ExportChoiceState {
  const mix = describeClipMix(selected);
  const availability: ChoiceAvailability = {
    allDisabled: selected.length === 0,
    originalDisabled: isOriginalUnavailable(mix, selected.length),
  };

  return {
    resolutionOptions: buildChoiceOptions(RESOLUTION_OPTIONS, availability),
    frameRateOptions: buildChoiceOptions(FRAME_RATE_OPTIONS, availability),
  };
}

function describeExportChoices(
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

export function resolveExportSelection(
  clips: readonly SelectionClip[],
  selectedIds: readonly string[],
  draft: ExportFormatDraft,
): ExportSelectionResolution {
  const selected = resolveSelectedClips(clips, selectedIds);
  const choiceState = describeSelectedChoices(selected);

  return {
    selected,
    choiceState,
    effectiveFormat: reconcileFormatDraftWithChoices(draft, choiceState),
  };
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
  summary: SelectionSummary,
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
    clipCount: summary.selectedCount,
    totalDurationMs: summary.totalDurationMs,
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
  const { selected, effectiveFormat } = resolveExportSelection(clips, selectedIds, draft);

  if (selected.length === 0) {
    return null;
  }

  return buildExportRequestFromSelection(
    dayId,
    selected,
    effectiveFormat,
    summarizeSelectedClips(selected),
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
