import { describe, expect, it } from '@jest/globals';
import { assertDayId, resolveTargetDayIds } from './exportDays';

describe('日付 ID の検証', () => {
  it('YYYY-MM-DD かつ実在する日付だけを受け付け、書式違い・非実在日・範囲外は投げる', () => {
    expect(() => assertDayId('2026-02-28')).not.toThrow();
    expect(() => assertDayId('2024-02-29')).not.toThrow();
    expect(() => assertDayId('2026-02-29')).toThrow();
    expect(() => assertDayId('2026-13-01')).toThrow();
    expect(() => assertDayId('2026-00-10')).toThrow();
    expect(() => assertDayId('2026-1-01')).toThrow();
    expect(() => assertDayId('')).toThrow();
  });
});

describe('対象日の候補', () => {
  it('前日と翌日を月跨ぎ・年跨ぎでも算出する', () => {
    expect(resolveTargetDayIds('2026-03-01')).toEqual({
      previous: '2026-02-28',
      today: '2026-03-01',
      next: '2026-03-02',
    });
    expect(resolveTargetDayIds('2026-12-31').next).toBe('2027-01-01');
  });
});
