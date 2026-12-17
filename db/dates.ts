import { padTwo } from '../utils/format';

function toLocalDate(dateOrMs: Date | number): Date {
  return dateOrMs instanceof Date ? dateOrMs : new Date(dateOrMs);
}

export function getLocalDateKey(dateOrMs: Date | number, padMonthDay: boolean): string {
  const date = toLocalDate(dateOrMs);
  const year = date.getFullYear();
  const month = padMonthDay ? padTwo(date.getMonth() + 1) : String(date.getMonth() + 1);
  const day = padMonthDay ? padTwo(date.getDate()) : String(date.getDate());

  return `${year}-${month}-${day}`;
}

export function getLocalDayId(dateOrMs: Date | number): string {
  return getLocalDateKey(dateOrMs, true);
}

export function getLocalHour(dateOrMs: Date | number): number {
  return toLocalDate(dateOrMs).getHours();
}
