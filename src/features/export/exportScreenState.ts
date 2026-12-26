import type {
  ClipFormatMap,
  ExportRequest,
  ExportRunRequest,
  FrameRateChoice,
  ResolutionChoice,
  SelectionClip,
  TargetDayOffset,
} from './exportTypes';
import { INITIAL_FRAME_RATE, INITIAL_RESOLUTION } from './exportTypes';
import type { TextOverlaySettings } from '../../shared/types/settings';
import type { ExportChoiceState, ExportFormatDraft } from './exportChoices';
import {
  buildExportRequest,
  buildExportRequestFromSelection,
  resolveExportSelection,
  selectFormatChoice,
} from './exportChoices';
import type { SelectionSummary } from './exportSelection';
import {
  normalizeClips,
  normalizeSelectedIds,
  pickSelectedIds,
  selectAllClips,
  summarizeSelectedClips,
  toggleClipSelection,
} from './exportSelection';
import { DEFAULT_TARGET_DAY, resolveTargetDayIds, type TargetDayIds } from './exportDays';

export type ExportScreenState = {
  baseDayId: string;
  targetDay: TargetDayOffset;
  clips: SelectionClip[];
  selectedIds: string[];
  selectionSeeded: boolean;
  format: ExportFormatDraft;
};

type ExportSnapshot = {
  clips: readonly SelectionClip[];
  formats: ClipFormatMap;
};

export function createExportScreenState(baseDayId: string): ExportScreenState {
  return {
    baseDayId,
    targetDay: DEFAULT_TARGET_DAY,
    clips: [],
    selectedIds: [],
    selectionSeeded: false,
    format: { resolution: INITIAL_RESOLUTION, frameRate: INITIAL_FRAME_RATE },
  };
}

export function withBaseDay(state: ExportScreenState, baseDayId: string): ExportScreenState {
  return state.baseDayId === baseDayId ? state : createExportScreenState(baseDayId);
}

export function withTargetDay(
  state: ExportScreenState,
  targetDay: TargetDayOffset,
): ExportScreenState {
  return targetDay === state.targetDay ? state : { ...state, targetDay };
}

export function withExportSnapshot(
  state: ExportScreenState,
  snapshot: ExportSnapshot,
): ExportScreenState {
  const clips = normalizeClips(
    snapshot.clips.map((clip) => {
      const format = snapshot.formats[clip.id];

      return { ...clip, format };
    }),
  );
  const selectedIds = state.selectionSeeded
    ? pickSelectedIds(clips, state.selectedIds)
    : clips.filter((clip) => clip.dayId === state.baseDayId).map((clip) => clip.id);

  return {
    ...state,
    clips,
    selectedIds,
    selectionSeeded: true,
  };
}

export function withToggleClip(state: ExportScreenState, clipId: string): ExportScreenState {
  return {
    ...state,
    selectedIds: toggleClipSelection(state.selectedIds, clipId, state.clips),
  };
}

export function withSelectVisible(state: ExportScreenState): ExportScreenState {
  const visibleIds = selectAllClips(readVisibleClips(state));

  return {
    ...state,
    selectedIds: normalizeSelectedIds([...state.selectedIds, ...visibleIds], state.clips),
  };
}

export function withClearVisible(state: ExportScreenState): ExportScreenState {
  const visibleIds = new Set(selectAllClips(readVisibleClips(state)));

  return {
    ...state,
    selectedIds: state.selectedIds.filter((id) => !visibleIds.has(id)),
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

export function readTargetDayIds(state: ExportScreenState): TargetDayIds {
  return resolveTargetDayIds(state.baseDayId);
}

function readVisibleClips(state: ExportScreenState): SelectionClip[] {
  const visibleDayId = readTargetDayIds(state)[state.targetDay];

  return state.clips.filter((clip) => clip.dayId === visibleDayId);
}

type ExportScreenView = {
  choiceState: ExportChoiceState;
  effectiveFormat: ExportFormatDraft;
  summary: SelectionSummary;
  visibleClips: SelectionClip[];
  allVisibleSelected: boolean;
  visibleSelectionCount: number;
  request: ExportRequest | null;
};

export function readExportScreenView(state: ExportScreenState): ExportScreenView {
  const { selected, choiceState, effectiveFormat } = resolveExportSelection(
    state.clips,
    state.selectedIds,
    state.format,
  );
  const summary = summarizeSelectedClips(selected);
  const visibleClips = readVisibleClips(state);
  const uniqueVisibleClips = normalizeClips(visibleClips);
  const visibleSelectionCount = pickSelectedIds(uniqueVisibleClips, state.selectedIds).length;

  return {
    choiceState,
    effectiveFormat,
    summary,
    visibleClips,
    allVisibleSelected:
      visibleSelectionCount > 0 && visibleSelectionCount === uniqueVisibleClips.length,
    visibleSelectionCount,
    request: buildExportRequestFromSelection(state.baseDayId, selected, effectiveFormat, summary),
  };
}

function readExportRequest(state: ExportScreenState): ExportRequest | null {
  return buildExportRequest(state.baseDayId, state.clips, state.selectedIds, state.format);
}

export function readRunRequest(
  state: ExportScreenState,
  overlay: TextOverlaySettings,
  simpleTime: boolean,
): ExportRunRequest | null {
  const selection = readExportRequest(state);

  if (selection === null) {
    return null;
  }

  return { selection, overlay, simpleTime };
}
