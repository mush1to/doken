import { describe, expect, it, jest } from '@jest/globals';
import type { Recording } from '../../shared/db/daysRepository';
import type { SaveRecordingInput } from '../../shared/storage/recordings';
import { createPreviewController } from './previewSave';

const RECORDING: Recording = {
  id: 'rec_1',
  dayId: '2026-03-01',
  startedAt: 1_772_000_000_000,
  hour: 7,
  durationMs: 5000,
  comment: '',
  fileName: 'recordings/1.mp4',
  isMuted: false,
};

const SOURCE_URI = 'file:///cache/capture.mp4';

type Deps = Parameters<typeof createPreviewController>[0];

function createDeps(overrides: Partial<Deps> = {}): {
  deps: Deps;
  removeSource: jest.Mock<(sourceUri: string) => Promise<void>>;
  onDiscard: jest.Mock<() => void>;
} {
  const removeSource = jest.fn(async (_sourceUri: string) => undefined);
  const onDiscard = jest.fn();
  const deps: Deps = {
    save: async (_input: SaveRecordingInput) => RECORDING,
    removeSource,
    onStatusChange: () => undefined,
    onFailed: () => undefined,
    onDiscard,
    ...overrides,
  };

  return { deps, removeSource, onDiscard };
}

describe('プレビューの破棄', () => {
  it('破棄で撮影元の URI を一度だけ削除してから戻る', async () => {
    const { deps, removeSource, onDiscard } = createDeps();
    const controller = createPreviewController(deps);

    controller.discard(SOURCE_URI);
    controller.discard(SOURCE_URI);

    expect(removeSource).toHaveBeenCalledTimes(1);
    expect(removeSource).toHaveBeenCalledWith(SOURCE_URI);
    expect(onDiscard).toHaveBeenCalledTimes(1);
    await Promise.resolve();
  });

  it('保存に成功したあとは削除せずに戻る', async () => {
    const { deps, removeSource, onDiscard } = createDeps();
    const controller = createPreviewController(deps);

    await controller.save({
      sourceUri: SOURCE_URI,
      startedAt: RECORDING.startedAt,
      durationMs: RECORDING.durationMs,
    });
    controller.discard(SOURCE_URI);

    expect(removeSource).not.toHaveBeenCalled();
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it('保存に失敗したあとの破棄では削除する', async () => {
    const { deps, removeSource } = createDeps({
      save: async () => {
        throw new Error('save failed');
      },
    });
    const controller = createPreviewController(deps);

    await controller.save({
      sourceUri: SOURCE_URI,
      startedAt: RECORDING.startedAt,
      durationMs: RECORDING.durationMs,
    });
    controller.discard(SOURCE_URI);

    expect(removeSource).toHaveBeenCalledTimes(1);
    await Promise.resolve();
  });

  it('破棄したあとは保存しない', async () => {
    const save = jest.fn(async (_input: SaveRecordingInput) => RECORDING);
    const onStatusChange = jest.fn();
    const onFailed = jest.fn();
    const { deps } = createDeps({ save, onStatusChange, onFailed });
    const controller = createPreviewController(deps);

    controller.discard(SOURCE_URI);
    await controller.save({
      sourceUri: SOURCE_URI,
      startedAt: RECORDING.startedAt,
      durationMs: RECORDING.durationMs,
    });

    expect(save).not.toHaveBeenCalled();
    expect(onStatusChange).not.toHaveBeenCalled();
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('保存中は破棄しない', async () => {
    let release: (() => void) | undefined;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { deps, removeSource, onDiscard } = createDeps({
      save: async () => {
        await pending;

        return RECORDING;
      },
    });
    const controller = createPreviewController(deps);

    const saving = controller.save({
      sourceUri: SOURCE_URI,
      startedAt: RECORDING.startedAt,
      durationMs: RECORDING.durationMs,
    });
    controller.discard(SOURCE_URI);

    expect(removeSource).not.toHaveBeenCalled();
    expect(onDiscard).not.toHaveBeenCalled();

    release?.();
    await saving;
  });
});
