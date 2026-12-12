import { listDays, listRecordings, type Recording } from '../db/daysRepository';
import { listTargetDayIds } from '../export/exportDays';
import type { RecordingSourceRejection } from '../storage/recordingFile';
import { formatClock, formatDurationClock } from '../utils/format';

export type DayDetailData = {
  dayExists: boolean;
  clips: Recording[];
  hasExportableClips: boolean;
};

export type PlaybackNotice = {
  title: string;
  body: string;
};

export const PLAYBACK_FAILURE_NOTICE: PlaybackNotice = {
  title: '動画を再生できません',
  body: '録画ファイルが見つからないか、再生できない形式です。一覧の削除から片付けてください。',
};

const PLAYBACK_REJECTION_NOTICES: Record<RecordingSourceRejection, PlaybackNotice> = {
  'unsafe-path': {
    title: '動画を再生できません',
    body: '録画ファイルの保存場所を確認できないため再生できません。一覧の削除から片付けてください。',
  },
  'unsupported-format': {
    title: '動画を再生できません',
    body: 'このアプリが対応していない形式のため再生できません。一覧の削除から片付けてください。',
  },
};

export async function loadDayDetail(dayId: string): Promise<DayDetailData> {
  const [days, recordings] = await Promise.all([listDays(), listRecordings(dayId)]);
  const exportDayIds = new Set(listTargetDayIds(dayId));

  return {
    dayExists: days.some((day) => day.id === dayId),
    clips: recordings,
    hasExportableClips:
      recordings.length > 0 ||
      days.some((day) => exportDayIds.has(day.id) && day.recordingCount > 0),
  };
}

export function describePlaybackFailure(reason: RecordingSourceRejection): PlaybackNotice {
  return PLAYBACK_REJECTION_NOTICES[reason];
}

export function formatClipClock(startedAt: number): string {
  const date = new Date(startedAt);

  if (Number.isNaN(date.getTime())) {
    return '--:--';
  }

  return formatClock(date);
}

export function formatClipLength(durationMs: number): string {
  return formatDurationClock(durationMs, '0:00', 'round', false);
}
