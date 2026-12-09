import type { Recording } from '../db/daysRepository';
import { listRecordings } from '../db/daysRepository';
import type { ClipFormat, SelectionClip } from './exportTypes';

export function readClipFormat(recording: Recording): ClipFormat | null {
  void recording;

  return null;
}

export function toSelectionClip(recording: Recording): SelectionClip {
  return {
    id: recording.id,
    startedAt: recording.startedAt,
    durationMs: recording.durationMs,
    format: readClipFormat(recording),
  };
}

export async function loadSelectionClips(dayId: string): Promise<SelectionClip[]> {
  const recordings = await listRecordings(dayId);

  return recordings.map(toSelectionClip);
}
