import { describe, expect, it } from '@jest/globals';
import { resolvePreviewLeaveAction } from './previewLeave';

describe('プレビューから戻るときの判定', () => {
  it('保存中は戻らず、保存済み・録画なし・破棄済みは確認せずに戻り、未保存は確認する', () => {
    expect(resolvePreviewLeaveAction('saving', false, false)).toBe('ignore');
    expect(resolvePreviewLeaveAction('saved', false, false)).toBe('leave');
    expect(resolvePreviewLeaveAction('idle', true, false)).toBe('leave');
    expect(resolvePreviewLeaveAction('idle', false, true)).toBe('leave');
    expect(resolvePreviewLeaveAction('idle', false, false)).toBe('confirm');
  });
});
