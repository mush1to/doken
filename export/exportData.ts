import type { Recording } from '../db/daysRepository';
import { listRecordings } from '../db/daysRepository';
import type { ClipFormat, SelectionClip } from './exportTypes';
import { resolveRecordingSource } from '../storage/recordingFile';
import { readNativeClipFormats } from './exportNative';

export type ClipFormatMap = Readonly<Record<string, ClipFormat | null>>;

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

export async function readClipFormatsFor(
  recordings: readonly Recording[],
): Promise<ClipFormatMap> {
  const paths = recordings.map((recording) => toUsablePath(recording.fileName) ?? '');
  const formats = await readNativeClipFormats(paths);

  return Object.fromEntries(
    recordings.map((recording, index) => [recording.id, formats[index] ?? null] as const),
  );
}

export function toSelectionClip(recording: Recording): SelectionClip {
  return {
    id: recording.id,
    startedAt: recording.startedAt,
    durationMs: recording.durationMs,
    format: null,
  };
}

export type SelectionSnapshot = {
  clips: SelectionClip[];
  formats: ClipFormatMap;
};

export async function loadSelectionSnapshot(dayId: string): Promise<SelectionSnapshot> {
  const recordings = await listRecordings(dayId);
  const formats = await readClipFormatsFor(recordings);

  return { clips: recordings.map(toSelectionClip), formats };
}
