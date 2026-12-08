function toLocalDate(dateOrMs: Date | number): Date {
  return dateOrMs instanceof Date ? dateOrMs : new Date(dateOrMs);
}

export function getLocalDayId(dateOrMs: Date | number): string {
  const date = toLocalDate(dateOrMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function getLocalHour(dateOrMs: Date | number): number {
  return toLocalDate(dateOrMs).getHours();
}
