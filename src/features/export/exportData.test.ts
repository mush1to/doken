import { describe, expect, it, jest } from '@jest/globals';
import type { Recording } from '../../shared/db/daysRepository';
import { listRecordings } from '../../shared/db/daysRepository';
import { loadSelectionSnapshot } from './exportData';

jest.mock('react-native-blob-util', () => ({
  __esModule: true,
  default: {
    fs: {
      dirs: { DocumentDir: '/docs' },
      exists: async () => true,
      mkdir: async () => undefined,
    },
  },
}));

jest.mock('../../shared/db/daysRepository', () => ({
  listRecordings: jest.fn(),
}));

jest.mock('./exportNative', () => ({
  readNativeClipFormats: jest.fn(async (paths: readonly string[]) =>
    paths.map(() => ({ width: 1920, height: 1080, fps: 30 })),
  ),
}));

function makeRecording(id: string, dayId: string): Recording {
  return {
    id,
    dayId,
    startedAt: 1_772_000_000_000,
    hour: 7,
    durationMs: 5000,
    comment: 'コメント ' + id,
    fileName: 'recordings/' + id + '.mp4',
    isMuted: false,
  };
}

describe('書き出しの選択スナップショット', () => {
  it('前日・当日・翌日の元の Recording を fileName・comment ごと保持して返す', async () => {
    const prev = makeRecording('prev-1', '2026-03-01');
    const today = makeRecording('today-1', '2026-03-02');
    const next = makeRecording('next-1', '2026-03-03');
    const byDay: Record<string, Recording[]> = {
      '2026-03-01': [prev],
      '2026-03-02': [today],
      '2026-03-03': [next],
    };
    const mockedList = jest.mocked(listRecordings);
    mockedList.mockImplementation(async (dayId: string) => byDay[dayId] ?? []);

    const snapshot = await loadSelectionSnapshot('2026-03-02');

    expect(mockedList.mock.calls.map(([dayId]) => dayId)).toEqual([
      '2026-03-01',
      '2026-03-02',
      '2026-03-03',
    ]);
    expect(snapshot.recordings).toEqual([prev, today, next]);
    expect(snapshot.clips.map((clip) => clip.id)).toEqual(['prev-1', 'today-1', 'next-1']);
  });
});
