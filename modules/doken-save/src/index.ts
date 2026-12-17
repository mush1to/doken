import type { SaveFileRequest, SaveFileResult } from './NativeDokenSave';
import NativeDokenSave from './NativeDokenSave';

export type { SaveFileRequest, SaveFileResult } from './NativeDokenSave';

export const SAVE_STATUS_SAVED = 'saved';
export const SAVE_STATUS_CANCELLED = 'cancelled';

export type SaveFileStatus = typeof SAVE_STATUS_SAVED | typeof SAVE_STATUS_CANCELLED | 'failed';

export type SaveFileFn = (request: SaveFileRequest) => Promise<SaveFileResult>;

export function saveFileIfLinked(): SaveFileFn | null {
  return NativeDokenSave == null ? null : saveFile;
}

export function saveFile(request: SaveFileRequest): Promise<SaveFileResult> {
  if (NativeDokenSave == null) {
    throw new Error('doken-save is not linked.');
  }

  return NativeDokenSave.saveFile(request);
}
