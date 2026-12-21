import { describe, expect, it } from '@jest/globals';
import { getSeekRatio, getSeekTimeAt } from './seekBar';

describe('シークバーの操作位置', () => {
  it('つまみをトラックの外まで動かしても再生位置は0秒から総時間の範囲に収まり、幅や総時間が無いときは0秒にする', () => {
    expect(getSeekTimeAt(-40, 200, 5)).toBe(0);
    expect(getSeekTimeAt(260, 200, 5)).toBe(5);
    expect(getSeekTimeAt(Number.NaN, 200, 5)).toBe(0);
    expect(getSeekTimeAt(100, 0, 5)).toBe(0);
    expect(getSeekTimeAt(100, 200, 0)).toBe(0);
    expect(getSeekTimeAt(100, 200, Number.NaN)).toBe(0);
  });
});

describe('シークバーの表示位置', () => {
  it('トラック内で選んだ位置の再生位置から求めた割合が、選んだ位置の割合と一致する', () => {
    for (const position of [0, 37.5, 100, 162, 200]) {
      expect(getSeekRatio(getSeekTimeAt(position, 200, 4.97), 4.97)).toBeCloseTo(position / 200);
    }
  });
});
