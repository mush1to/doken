import type { PreviewSaveStatus } from './previewSave';

export type PreviewLeaveAction = 'ignore' | 'leave' | 'confirm';

export function resolvePreviewLeaveAction(
  saveStatus: PreviewSaveStatus,
  sourceMissing: boolean,
  discarded: boolean,
): PreviewLeaveAction {
  if (saveStatus === 'saving') {
    return 'ignore';
  }

  if (discarded || saveStatus === 'saved' || sourceMissing) {
    return 'leave';
  }

  return 'confirm';
}
