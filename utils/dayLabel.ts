export function formatDayLabel(dayId: string): string {
  const [year, month, day] = dayId.split('-');

  return `${year}/${month}/${day}`;
}
