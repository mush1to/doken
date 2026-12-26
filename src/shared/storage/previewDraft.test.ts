import { describe, expect, it } from '@jest/globals';
import type { Recording } from '../db/daysRepository';
import type { PreviewParams } from '../types/navigation';
import { createPreviewDraft, type PreviewDraft } from './previewDraft';

const PARAMS: PreviewParams = {
  uri: 'file:///cache/capture.mp4',
  startedAt: 1_772_000_000_000,
  durationMs: 5000,
  comment: '朝',
  width: 1920,
  height: 1080,
  fps: 30,
};

const KEPT_PATH = '/documents/preview/capture.mp4';

const RECORDING: Recording = {
  id: 'rec_1',
  dayId: '2026-03-01',
  startedAt: PARAMS.startedAt,
  hour: 7,
  durationMs: PARAMS.durationMs,
  comment: '',
  fileName: 'recordings/1.mp4',
  isMuted: false,
};

function createDevice() {
  const files = new Set([PARAMS.uri]);
  const savedStartedAt = new Set<number>();
  let stored: string | undefined;

  const launch = (): PreviewDraft =>
    createPreviewDraft({
      read: () => stored,
      write: (value) => {
        stored = value;
      },
      clear: () => {
        stored = undefined;
      },
      resolveKeptPath: (name) => `/documents/preview/${name}`,
      exists: async (path) => files.has(path),
      move: async (sourcePath, destinationPath) => {
        files.delete(sourcePath);
        files.add(destinationPath);
      },
      remove: async (path) => {
        files.delete(path.replace('file:///documents', '/documents'));
      },
      save: async () => RECORDING,
      isSaved: async (startedAt) => savedStartedAt.has(startedAt),
    });

  return { files, savedStartedAt, launch };
}

describe('未保存プレビューの復帰', () => {
  it('再起動後に編集済みのコメントと移動済みの動画で復帰する', async () => {
    const device = createDevice();
    const draft = device.launch();

    draft.remember(PARAMS);
    await draft.openSource(PARAMS.uri);
    draft.updateComment(PARAMS.uri, '夕方');
    device.files.delete(PARAMS.uri);

    const relaunched = device.launch();
    const restored = await relaunched.restore();

    expect(restored).toEqual({ ...PARAMS, comment: '夕方' });
    expect(await relaunched.openSource(PARAMS.uri)).toBe(`file://${KEPT_PATH}`);
  });

  it.each<[string, (draft: PreviewDraft, files: Set<string>) => Promise<unknown>]>([
    [
      '保存',
      (draft) =>
        draft.save({
          sourceUri: `file://${KEPT_PATH}`,
          startedAt: PARAMS.startedAt,
          durationMs: PARAMS.durationMs,
        }),
    ],
    ['破棄', (draft) => draft.discard(PARAMS.uri)],
    ['元ファイルの消失', async (_draft, files) => files.clear()],
  ])('%s のあとは復帰せず動画も残さない', async (_name, finish) => {
    const device = createDevice();
    const draft = device.launch();

    draft.remember(PARAMS);
    await draft.openSource(PARAMS.uri);
    await finish(draft, device.files);

    expect(await draft.restore()).toBeNull();

    draft.updateComment(PARAMS.uri, '夕方');

    expect(await device.launch().restore()).toBeNull();
    expect(device.files.size).toBe(0);
  });

  it('保存済みの動画は下書きが残っていても復帰しない', async () => {
    const device = createDevice();
    const draft = device.launch();

    draft.remember(PARAMS);
    device.savedStartedAt.add(PARAMS.startedAt);

    expect(await device.launch().restore()).toBeNull();
  });
});
