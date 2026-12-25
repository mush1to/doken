import { describe, expect, it } from '@jest/globals';
import { formatExportClock } from './exportCopy';

describe('焼き込む時刻の整形', () => {
  it('シンプル表示では時を2桁のまま残して分を00にし、オフと時刻不明では元の文字を保つ', () => {
    expect(formatExportClock('17:34', true)).toBe('17:00');
    expect(formatExportClock('09:05', true)).toBe('09:00');
    expect(formatExportClock('17:34', false)).toBe('17:34');
    expect(formatExportClock('--:--', true)).toBe('--:--');
  });
});
