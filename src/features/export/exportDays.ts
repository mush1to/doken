import { getLocalDayId } from '../../shared/db/dates';
import type { TargetDayOffset } from './exportTypes';

export type TargetDayIds = Record<TargetDayOffset, string>;

export const TARGET_DAY_OPTIONS: readonly { key: TargetDayOffset; label: string }[] = [
  { key: 'previous', label: '前日' },
  { key: 'today', label: '当日' },
  { key: 'next', label: '翌日' },
];

export const DEFAULT_TARGET_DAY: TargetDayOffset = 'today';

const DAY_ID_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const LOCAL_NOON_HOUR = 12;

export function assertDayId(dayId: string): void {
  const match = DAY_ID_PATTERN.exec(dayId);

  if (match === null) {
    throw new Error(`Invalid day id: ${dayId}`);
  }

  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day), LOCAL_NOON_HOUR);

  if (
    date.getFullYear() !== Number(year) ||
    date.getMonth() !== Number(month) - 1 ||
    date.getDate() !== Number(day)
  ) {
    throw new Error(`Invalid day id: ${dayId}`);
  }
}

function shiftDayId(dayId: string, offsetDays: number): string {
  const match = DAY_ID_PATTERN.exec(dayId);

  if (match === null) {
    return dayId;
  }

  const [, year, month, day] = match;
  const shifted = new Date(
    Number(year),
    Number(month) - 1,
    Number(day) + offsetDays,
    LOCAL_NOON_HOUR,
  );

  return getLocalDayId(shifted);
}

export function resolveTargetDayIds(baseDayId: string): TargetDayIds {
  return {
    previous: shiftDayId(baseDayId, -1),
    today: baseDayId,
    next: shiftDayId(baseDayId, 1),
  };
}

export function listTargetDayIds(baseDayId: string): string[] {
  const ids = resolveTargetDayIds(baseDayId);

  return [...new Set([ids.previous, ids.today, ids.next])];
}
