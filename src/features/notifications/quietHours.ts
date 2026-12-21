import { normalizeQuietHour } from '../../shared/settingsRules';
import type { NotificationSettings } from '../../shared/types/settings';

export function isQuietHour(hour: number, settings: NotificationSettings): boolean {
  if (!settings.quietHoursEnabled) {
    return false;
  }

  const target = normalizeQuietHour(hour);
  const start = normalizeQuietHour(settings.quietHoursStartHour);
  const end = normalizeQuietHour(settings.quietHoursEndHour);

  if (start === end) {
    return target === start;
  }

  if (start < end) {
    return target >= start && target <= end;
  }

  return target >= start || target <= end;
}
