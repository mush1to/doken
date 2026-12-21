import { describe, expect, it } from '@jest/globals';
import type { NotificationSettings } from '../../shared/types/settings';
import { isQuietHour } from './quietHours';

const BASE: NotificationSettings = {
  hourlyEnabled: true,
  quietHoursEnabled: true,
  quietHoursStartHour: 22,
  quietHoursEndHour: 7,
};

describe('休止時間の判定', () => {
  it('開始と終了の両端を含み、日をまたぐ範囲も判定し、開始と終了が同じなら1時間だけ、無効時は常に休止しない', () => {
    expect(isQuietHour(22, BASE)).toBe(true);
    expect(isQuietHour(7, BASE)).toBe(true);
    expect(isQuietHour(23, BASE)).toBe(true);
    expect(isQuietHour(3, BASE)).toBe(true);
    expect(isQuietHour(25, BASE)).toBe(true);
    expect(isQuietHour(8, BASE)).toBe(false);
    expect(isQuietHour(21, BASE)).toBe(false);

    const daytime: NotificationSettings = {
      ...BASE,
      quietHoursStartHour: 9,
      quietHoursEndHour: 17,
    };

    expect(isQuietHour(9, daytime)).toBe(true);
    expect(isQuietHour(17, daytime)).toBe(true);
    expect(isQuietHour(18, daytime)).toBe(false);
    expect(isQuietHour(8, daytime)).toBe(false);

    const singleHour: NotificationSettings = {
      ...BASE,
      quietHoursStartHour: 5,
      quietHoursEndHour: 5,
    };

    expect(isQuietHour(5, singleHour)).toBe(true);
    expect(isQuietHour(6, singleHour)).toBe(false);

    expect(isQuietHour(3, { ...BASE, quietHoursEnabled: false })).toBe(false);
  });
});
