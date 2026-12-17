import { describe, expect, it, jest } from '@jest/globals';
import type { SaveFileFn, SaveFileRequest, SaveFileResult } from '../modules/doken-save/src';
import { runExportSave } from './exportSave';

jest.mock('react-native', () => ({
  TurboModuleRegistry: { get: () => null },
}));

const OUTPUT_PATH = '/docs/exports/day-1-100.mp4';
const FILE_NAME = 'day-1.mp4';

function resultFor(status: string): SaveFileResult {
  return { status, uri: 'content://saved', reason: '' };
}

const notLinkedSave: SaveFileFn = async () => {
  throw new Error('doken-save is not linked.');
};

describe('書き出しファイルの保存と後始末', () => {
  it('保存先へ渡し終わった直後に書き出しファイルを消し、保存結果の種別を返す', async () => {
    const events: string[] = [];
    const cases: { status: string; phase: string }[] = [
      { status: 'saved', phase: 'saved' },
      { status: 'cancelled', phase: 'cancelled' },
      { status: 'failed', phase: 'failed' },
    ];

    for (const item of cases) {
      events.length = 0;
      const request: SaveFileRequest[] = [];
      const save: SaveFileFn = async (value) => {
        events.push('save');
        request.push(value);

        return resultFor(item.status);
      };
      const remove = jest.fn(async (path: string) => {
        events.push(`remove:${path}`);
      });
      const outcome = await runExportSave(save, OUTPUT_PATH, FILE_NAME, remove);

      expect(outcome.phase).toBe(item.phase);

      if (outcome.phase === 'saved') {
        expect(outcome.fileName).toBe(FILE_NAME);
      }

      expect(request).toEqual([
        { sourcePath: OUTPUT_PATH, fileName: FILE_NAME, mimeType: 'video/mp4' },
      ]);
      expect(remove).toHaveBeenCalledWith(OUTPUT_PATH);
      expect(events).toEqual(['save', `remove:${OUTPUT_PATH}`]);
    }
  });

  it('保存先を選べない端末と例外では失敗を返し、削除に失敗しても保存結果を保つ', async () => {
    const remove = jest.fn(async (_path: string) => undefined);
    const saveFailure = await runExportSave(null, OUTPUT_PATH, FILE_NAME, remove);

    expect(saveFailure.phase).toBe('failed');
    expect(remove).toHaveBeenCalledWith(OUTPUT_PATH);

    const removeOnReject = jest.fn(async (_path: string) => undefined);
    const rejected = await runExportSave(notLinkedSave, OUTPUT_PATH, FILE_NAME, removeOnReject);

    expect(rejected.phase).toBe('failed');
    expect(removeOnReject).toHaveBeenCalledWith(OUTPUT_PATH);

    const throwingRemove = jest.fn(async (_path: string) => {
      throw new Error('unlink failed');
    });
    const saved = await runExportSave(
      async () => resultFor('saved'),
      OUTPUT_PATH,
      FILE_NAME,
      throwingRemove,
    );

    expect(saved.phase).toBe('saved');

    if (saved.phase === 'saved') {
      expect(saved.fileName).toBe(FILE_NAME);
    }

    expect(throwingRemove).toHaveBeenCalledWith(OUTPUT_PATH);
  });
});
