import type { DaySummary, Recording } from '../db/daysRepository';
import { listDays, listRecordings } from '../db/daysRepository';
import { splitDurationMs } from '../utils/duration';

export type HomeDay = {
  id: string;
  summary: DaySummary | undefined;
};

export type HomeDayData = {
  summaries: DaySummary[];
  days: HomeDay[];
  recordedHours: number[];
};

export function collectRecordedHours(recordings: Recording[]): number[] {
  const hours = new Set<number>();

  for (const recording of recordings) {
    if (recording.hour >= 0 && recording.hour < 24) {
      hours.add(recording.hour);
    }
  }

  const recordedHours: number[] = [];

  for (let hour = 0; hour < 24; hour += 1) {
    if (hours.has(hour)) {
      recordedHours.push(hour);
    }
  }

  return recordedHours;
}

export function buildHomeDays(
  summaries: DaySummary[],
  todayId: string,
): HomeDay[] {
  const todaySummary = summaries.find((summary) => summary.id === todayId);
  const otherDays = summaries
    .filter((summary) => summary.id !== todayId)
    .map((summary) => ({ id: summary.id, summary }));

  return [{ id: todayId, summary: todaySummary }, ...otherDays];
}

export async function loadHomeDays(todayId: string): Promise<HomeDayData> {
  const [summaries, todayRecordings] = await Promise.all([
    listDays(),
    listRecordings(todayId),
  ]);

  return {
    summaries,
    days: buildHomeDays(summaries, todayId),
    recordedHours: collectRecordedHours(todayRecordings),
  };
}

export function formatTotalDuration(totalDurationMs: number): string {
  const duration = splitDurationMs(totalDurationMs);

  if (duration === null) {
    return '00:00';
  }

  const minutes = String(duration.minutes).padStart(2, '0');
  const seconds = String(duration.seconds).padStart(2, '0');

  return `${minutes}:${seconds}`;
}
