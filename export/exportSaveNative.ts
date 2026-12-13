import type { SaveFileFn } from '../modules/doken-save/src';
import { saveFileIfLinked } from '../modules/doken-save/src';

export function readSaveFileFn(): SaveFileFn | null {
  return saveFileIfLinked();
}
