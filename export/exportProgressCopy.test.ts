import { describe, expect, it } from '@jest/globals';
import type { ExportRunState } from './exportRunState';
import { readExportFailure } from './exportFailureCopy';
import { resolveExportModalView } from './exportProgressCopy';

function succeededState(
  save: Extract<ExportRunState, { phase: 'succeeded' }>['save'],
): Extract<ExportRunState, { phase: 'succeeded' }> {
  return {
    phase: 'succeeded',
    jobId: 'job-1',
    request: {
      selection: {
        dayId: '2026-03-01',
        clipIds: ['clip-1'],
        clipCount: 1,
        totalDurationMs: 5000,
        resolution: { choice: '720p', width: 1280, height: 720 },
        frameRate: { choice: '30fps', fps: 30 },
      },
      overlay: {
        timeFont: 'rounded-mgenplus-1p-heavy',
        timeFontSize: 96,
        commentFont: 'FORMUDPGothic-Regular',
        commentFontSize: 48,
        textGap: 0,
      },
    },
    startedAt: 1000,
    result: {
      outputPath: '/docs/exports/day-1-100.mp4',
      width: 1280,
      height: 720,
      fps: 30,
      frameCount: 150,
    },
    save,
  };
}

describe('書き出し完了モーダルの操作と案内', () => {
  it('保存前だけ保存ボタンと削除の案内を出し、保存の成功・キャンセル・失敗のあとは閉じるだけにする', () => {
    const idle = resolveExportModalView(succeededState({ phase: 'idle' }), 2000);
    const saving = resolveExportModalView(succeededState({ phase: 'saving' }), 2000);
    const saved = resolveExportModalView(
      succeededState({ phase: 'saved', fileName: 'day-1.mp4' }),
      2000,
    );
    const cancelled = resolveExportModalView(
      succeededState({
        phase: 'cancelled',
        message: '保存を取りやめました。書き出しファイルは削除しました。',
      }),
      2000,
    );
    const failed = resolveExportModalView(
      succeededState({
        phase: 'failed',
        message: '保存に失敗しました。書き出しファイルは削除しました。',
      }),
      2000,
    );

    expect(idle).toMatchObject({
      kind: 'success',
      actions: ['save', 'close'],
      hint: '保存先を選ぶと、書き出しファイルは削除されます。',
    });
    expect(saving).toMatchObject({ kind: 'success', actions: [], hint: null });
    expect(saved).toMatchObject({ kind: 'success', actions: ['close'], hint: null });
    expect(cancelled).toMatchObject({ kind: 'success', actions: ['close'], hint: null });
    expect(failed).toMatchObject({ kind: 'success', actions: ['close'], hint: null });
  });
});

describe('書き出し失敗の文言', () => {
  it('内部理由が分からない失敗でも時間をおいてやり直す案内を出さない', () => {
    const failure = readExportFailure('unknown-reason');

    expect(failure.message).not.toContain('時間をおいて');
    expect(failure.message).toContain('書き出しに失敗しました');
  });
});
