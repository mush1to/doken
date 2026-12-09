import type { ExportSaveFn } from './exportSave';
import NativeDokenSave from '../modules/doken-save/src/NativeDokenSave';
import { saveFile } from '../modules/doken-save/src';

export function readSaveFileFn(): ExportSaveFn | null {
  return NativeDokenSave == null ? null : saveFile;
}
