import type { DaySummary, Recording } from '../db/daysRepository';
import { listDays, listRecordings } from '../db/daysRepository';
import { splitDurationMs } from '../utils/duration';

export type HomeDayData = {
  summaries: DaySummary[];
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

export async function loadHomeDays(todayId: string): Promise<HomeDayData> {
  const [summaries, todayRecordings] = await Promise.all([
    listDays(),
    listRecordings(todayId),
  ]);

  return { summaries, recordedHours: collectRecordedHours(todayRecordings) };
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
