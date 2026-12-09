import { listDays, listRecordings, type Recording } from '../db/daysRepository';
import type { RecordingSourceRejection } from '../storage/recordingFile';
import { splitDurationMs } from '../utils/duration';

export type DayDetailData = {
  dayExists: boolean;
  clips: Recording[];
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

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export async function loadDayDetail(dayId: string): Promise<DayDetailData> {
  const [days, recordings] = await Promise.all([listDays(), listRecordings(dayId)]);

  return {
    dayExists: days.some((day) => day.id === dayId),
    clips: recordings,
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

  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatClipLength(durationMs: number): string {
  const duration = splitDurationMs(durationMs);

  if (duration === null) {
    return '0:00';
  }

  return `${duration.minutes}:${pad(duration.seconds)}`;
}
