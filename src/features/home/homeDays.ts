import type { DaySummary, Recording } from '../../shared/db/daysRepository';
import { deleteEmptyPastDays, listDays, listRecordings } from '../../shared/db/daysRepository';
import { formatDurationClock } from '../../shared/utils/format';

export type HomeDay = {
  id: string;
  summary: DaySummary | undefined;
};

type HomeDayData = {
  days: HomeDay[];
  recordedHours: number[];
};

function collectRecordedHours(recordings: Recording[]): number[] {
  const hours = new Set<number>();

  for (const recording of recordings) {
    hours.add(recording.hour);
  }

  const recordedHours: number[] = [];

  for (let hour = 0; hour < 24; hour += 1) {
    if (hours.has(hour)) {
      recordedHours.push(hour);
    }
  }

  return recordedHours;
}

function buildHomeDays(summaries: DaySummary[], todayId: string): HomeDay[] {
  const todaySummary = summaries.find((summary) => summary.id === todayId);
  const otherDays = summaries
    .filter((summary) => summary.id !== todayId)
    .map((summary) => ({ id: summary.id, summary }));

  return [{ id: todayId, summary: todaySummary }, ...otherDays];
}

let launchCleanup: Promise<void> | undefined;

function prepareHomeOnLaunch(todayId: string): Promise<void> {
  launchCleanup ??= deleteEmptyPastDays(todayId).catch(() => undefined);

  return launchCleanup;
}

export async function loadHomeDays(todayId: string): Promise<HomeDayData> {
  await prepareHomeOnLaunch(todayId);

  const [summaries, todayRecordings] = await Promise.all([listDays(), listRecordings(todayId)]);

  return {
    days: buildHomeDays(summaries, todayId),
    recordedHours: collectRecordedHours(todayRecordings),
  };
}

export function formatTotalDuration(totalDurationMs: number): string {
  return formatDurationClock(totalDurationMs, '00:00', 'round');
}
