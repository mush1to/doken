import type { Recording } from '../../shared/db/daysRepository';
import { listRecordings } from '../../shared/db/daysRepository';
import type { ClipFormatMap, SelectionClip } from './exportTypes';

import { resolveRecordingSource } from '../../shared/storage/recordingFile';
import { readNativeClipFormats } from './exportNative';
import { assertDayId, listTargetDayIds } from './exportDays';

export function resolveRecordingPath(fileName: string): string | null {
  const source = resolveRecordingSource(fileName);

  if (!source.ok) {
    return null;
  }

  return decodeURIComponent(source.uri.replace(/^file:\/\//, ''));
}

function toUsablePath(fileName: string): string | null {
  const path = resolveRecordingPath(fileName);

  return path === null || path.length === 0 ? null : path;
}

export async function readClipFormatsFor(recordings: readonly Recording[]): Promise<ClipFormatMap> {
  const paths = recordings.map((recording) => toUsablePath(recording.fileName) ?? '');
  const formats = await readNativeClipFormats(paths);

  return Object.fromEntries(
    recordings.map((recording, index) => [recording.id, formats[index] ?? null] as const),
  );
}

function toSelectionClip(recording: Recording): SelectionClip {
  return {
    id: recording.id,
    dayId: recording.dayId,
    startedAt: recording.startedAt,
    durationMs: recording.durationMs,
    isMuted: recording.isMuted,
    format: null,
  };
}

type SelectionSnapshot = {
  clips: SelectionClip[];
  formats: ClipFormatMap;
};

export async function listRecordingsAround(baseDayId: string): Promise<Recording[]> {
  const lists = await Promise.all(
    listTargetDayIds(baseDayId).map((dayId) => listRecordings(dayId)),
  );

  return lists.flat();
}

export async function loadSelectionSnapshot(baseDayId: string): Promise<SelectionSnapshot> {
  assertDayId(baseDayId);

  const recordings = await listRecordingsAround(baseDayId);
  const formats = await readClipFormatsFor(recordings);

  return { clips: recordings.map(toSelectionClip), formats };
}
