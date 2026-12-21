import { describe, expect, it, jest } from '@jest/globals';
import type { ExportLeftoverDeps } from './exportLeftovers';
import { removeAllExportFiles, removeExportLeftovers } from './exportLeftovers';

jest.mock('../../shared/storage/files', () => ({
  resolveDocumentPath: (...segments: string[]) => ['/docs', ...segments].join('/'),
}));

function createDeps(
  names: readonly string[],
  remove: (path: string) => Promise<void> = async () => undefined,
): {
  deps: ExportLeftoverDeps;
  removed: string[];
  list: jest.Mock<() => Promise<readonly string[]>>;
} {
  const removed: string[] = [];
  const list = jest.fn(async () => names);
  const deps: ExportLeftoverDeps = {
    exportsDir: '/docs/exports',
    exists: async () => true,
    list,
    remove: async (path: string) => {
      removed.push(path);
      await remove(path);
    },
  };

  return { deps, removed, list };
}

describe('書き出しフォルダの掃除', () => {
  it('起動時の掃除は完成した動画と一時ファイルを含む全ファイルを消し、終了直後の掃除は一時ファイルだけを消す', async () => {
    const names = [
      '2026-03-01-100.mp4',
      '2026-03-01-100-1.mp4',
      '2026-03-01-100.part',
      '2026-03-01-100-1.mp4.claim',
      '2026-03-01-100.encoded.mp4',
      '2026-03-01-100.PART',
    ];

    const launch = createDeps(names);

    await removeAllExportFiles(launch.deps);

    expect(launch.removed).toEqual(names.map((name) => `/docs/exports/${name}`));

    const leftovers = createDeps(names);

    await removeExportLeftovers(leftovers.deps);

    expect(leftovers.removed).toEqual([
      '/docs/exports/2026-03-01-100.part',
      '/docs/exports/2026-03-01-100-1.mp4.claim',
      '/docs/exports/2026-03-01-100.encoded.mp4',
      '/docs/exports/2026-03-01-100.PART',
    ]);
  });

  it('削除に失敗したファイルがあっても残りを消し、フォルダが無ければ何もしない', async () => {
    const failed = '/docs/exports/2026-03-01-100.mp4';
    const { deps, removed } = createDeps(
      ['2026-03-01-100.mp4', 'b.part', 'c.mp4'],
      async (path) => {
        if (path === failed) {
          throw new Error('unlink failed');
        }
      },
    );

    await removeAllExportFiles(deps);

    expect(removed).toEqual([failed, '/docs/exports/b.part', '/docs/exports/c.mp4']);

    const list = jest.fn(async () => ['a.mp4'] as readonly string[]);
    const remove = jest.fn(async () => undefined);

    await removeAllExportFiles({
      exportsDir: '/docs/exports',
      exists: async () => false,
      list,
      remove,
    });

    expect(list).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});
