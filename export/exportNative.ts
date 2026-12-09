import type { ClipFormat } from './exportTypes';
import type { ClipFormatResult } from '../modules/doken-export/src/NativeDokenExport';
import { readClipFormat as readClipFormatNative } from 'doken-export';

export async function readNativeClipFormat(path: string): Promise<ClipFormat | null> {
  const result: ClipFormatResult = await readClipFormatNative(path);

  if (result.width <= 0 || result.height <= 0 || result.fps <= 0) {
    return null;
  }

  return {
    width: result.width,
    height: result.height,
    fps: Math.round(result.fps * 100) / 100,
  };
}
