import type { Recording } from '../db/daysRepository';
import { listRecordings } from '../db/daysRepository';
import type { ClipFormat, SelectionClip } from './exportTypes';
import { resolveRecordingSource } from '../storage/recordingFile';
import { readNativeClipFormat } from './exportNative';

export type ClipFormatMap = Readonly<Record<string, ClipFormat | null>>;

export function resolveRecordingPath(fileName: string): string | null {
  const source = resolveRecordingSource(fileName);

  if (!source.ok) {
    return null;
  }

  return decodeURIComponent(source.uri.replace(/^file:\/\//, ''));
}

export async function readClipFormat(recording: Recording): Promise<ClipFormat | null> {
  const path = resolveRecordingPath(recording.fileName);

  if (path === null) {
    return null;
  }

  try {
    return await readNativeClipFormat(path);
  } catch {
    return null;
  }
}

export function toSelectionClip(recording: Recording): SelectionClip {
  return {
    id: recording.id,
    startedAt: recording.startedAt,
    durationMs: recording.durationMs,
    format: null,
  };
}

export async function loadSelectionClips(dayId: string): Promise<SelectionClip[]> {
  const recordings = await listRecordings(dayId);

  return recordings.map(toSelectionClip);
}

export async function loadSelectionClipFormats(dayId: string): Promise<ClipFormatMap> {
  const recordings = await listRecordings(dayId);
  const entries = await Promise.all(
    recordings.map(async (recording) => {
      const format = await readClipFormat(recording);

      return [recording.id, format] as const;
    }),
  );

  return Object.fromEntries(entries);
}
