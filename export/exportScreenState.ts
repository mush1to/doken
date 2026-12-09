import type {
  ClipFormat,
  ExportRequest,
  ExportRunRequest,
  FrameRateChoice,
  ResolutionChoice,
  SelectionClip,
  TargetDayOffset,
} from './exportTypes';
import { DEFAULT_FRAME_RATE, DEFAULT_RESOLUTION } from './exportTypes';
import type { TextOverlaySettings } from '../types/settings';
import type { ExportChoiceState, ExportFormatDraft } from './exportChoices';
import {
  buildExportRequest,
  describeExportChoices,
  reconcileFormatDraft,
  selectFormatChoice,
} from './exportChoices';
import {
  clearSelection,
  isAllSelected,
  normalizeClips,
  normalizeSelectedIds,
  resolveSelectedClips,
  selectAllClips,
  toggleClipSelection,
} from './exportSelection';
import { DEFAULT_TARGET_DAY, resolveTargetDayId } from './exportDays';

export type ExportScreenState = {
  targetDay: TargetDayOffset;
  dayId: string;
  clips: SelectionClip[];
  selectedIds: string[];
  format: ExportFormatDraft;
};

export type ExportClipFormats = Readonly<Record<string, ClipFormat | null>>;

export function createExportScreenState(nowMs: number): ExportScreenState {
  return {
    targetDay: DEFAULT_TARGET_DAY,
    dayId: resolveTargetDayId(nowMs, DEFAULT_TARGET_DAY),
    clips: [],
    selectedIds: [],
    format: { resolution: DEFAULT_RESOLUTION, frameRate: DEFAULT_FRAME_RATE },
  };
}

export function withTargetDay(
  state: ExportScreenState,
  targetDay: TargetDayOffset,
  nowMs: number,
): ExportScreenState {
  const dayId = resolveTargetDayId(nowMs, targetDay);

  if (targetDay === state.targetDay && dayId === state.dayId) {
    return state;
  }

  return {
    targetDay,
    dayId,
    clips: [],
    selectedIds: [],
    format: state.format,
  };
}

export function withExportClips(
  state: ExportScreenState,
  clips: readonly SelectionClip[],
): ExportScreenState {
  const normalized = normalizeClips(clips);
  const selectedIds = normalizeSelectedIds(state.selectedIds, normalized);

  return {
    ...state,
    clips: normalized,
    selectedIds,
    format: reconcileFormatDraft(state.format, normalized, selectedIds),
  };
}

export function withExportClipFormats(
  state: ExportScreenState,
  formats: ExportClipFormats,
): ExportScreenState {
  const clips = state.clips.map((clip) => {
    const format = formats[clip.id];

    return format === undefined ? clip : { ...clip, format };
  });

  return {
    ...state,
    clips,
    format: reconcileFormatDraft(state.format, clips, state.selectedIds),
  };
}

export function withToggleClip(state: ExportScreenState, clipId: string): ExportScreenState {
  const selectedIds = toggleClipSelection(state.selectedIds, clipId, state.clips);

  return {
    ...state,
    selectedIds,
    format: reconcileFormatDraft(state.format, state.clips, selectedIds),
  };
}

export function withSelectAll(state: ExportScreenState): ExportScreenState {
  const selectedIds = selectAllClips(state.clips);

  return {
    ...state,
    selectedIds,
    format: reconcileFormatDraft(state.format, state.clips, selectedIds),
  };
}

export function withSelectNone(state: ExportScreenState): ExportScreenState {
  return {
    ...state,
    selectedIds: clearSelection(),
    format: reconcileFormatDraft(state.format, state.clips, []),
  };
}

export function withFormatChoice(
  state: ExportScreenState,
  field: 'resolution' | 'frameRate',
  key: ResolutionChoice | FrameRateChoice,
): ExportScreenState {
  const format = selectFormatChoice(state.format, field, key, state.clips, state.selectedIds);

  return format === state.format ? state : { ...state, format };
}

export function readChoiceState(state: ExportScreenState): ExportChoiceState {
  return describeExportChoices(state.clips, state.selectedIds);
}

export function readSelectedClips(state: ExportScreenState): SelectionClip[] {
  return resolveSelectedClips(state.clips, state.selectedIds);
}

export function readAllSelected(state: ExportScreenState): boolean {
  return isAllSelected(state.clips, state.selectedIds);
}

export function readExportRequest(state: ExportScreenState): ExportRequest | null {
  return buildExportRequest(state.dayId, state.clips, state.selectedIds, state.format);
}

export function readRunRequest(
  state: ExportScreenState,
  overlay: TextOverlaySettings,
): ExportRunRequest | null {
  const selection = readExportRequest(state);

  if (selection === null) {
    return null;
  }

  return { selection, overlay };
}
