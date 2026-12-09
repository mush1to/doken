import { getLocalDayId } from '../db/dates';
import type { TargetDayOffset } from './exportTypes';

export type TargetDayIds = Record<TargetDayOffset, string>;

export const TARGET_DAY_OPTIONS: readonly { key: TargetDayOffset; label: string }[] = [
  { key: 'previous', label: '前日' },
  { key: 'today', label: '当日' },
  { key: 'next', label: '翌日' },
];

export const DEFAULT_TARGET_DAY: TargetDayOffset = 'today';

export function shiftLocalDay(nowMs: number, offsetDays: number): string {
  const now = new Date(nowMs);

  if (Number.isNaN(now.getTime())) {
    return getLocalDayId(nowMs);
  }

  const shifted = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);

  return getLocalDayId(shifted);
}

export function resolveTargetDayIds(nowMs: number): TargetDayIds {
  return {
    previous: shiftLocalDay(nowMs, -1),
    today: shiftLocalDay(nowMs, 0),
    next: shiftLocalDay(nowMs, 1),
  };
}

export function resolveTargetDayId(nowMs: number, offset: TargetDayOffset): string {
  return resolveTargetDayIds(nowMs)[offset];
}
