import type { SaveFileFn } from '../../../modules/doken-save/src';
import { saveFile } from '../../../modules/doken-save/src';

export function readSaveFileFn(): SaveFileFn {
  return saveFile;
}
