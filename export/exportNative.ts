import type { ClipFormat } from './exportTypes';
import { isUsableClipFormat } from './exportTypes';
import type { ClipFormatResult } from '../modules/doken-export/src/NativeDokenExport';
import { readClipFormats as readClipFormatsNative } from 'doken-export';

export function toClipFormat(result: ClipFormatResult | null | undefined): ClipFormat | null {
  if (result === null || result === undefined) {
    return null;
  }

  if (!isUsableClipFormat(result, 'non-positive')) {
    return null;
  }

  return {
    width: result.width,
    height: result.height,
    fps: result.fps,
  };
}

export function toExportFrameRate(fps: number): number {
  return Math.max(1, Math.round(fps));
}

export async function readNativeClipFormats(
  paths: readonly string[],
): Promise<readonly (ClipFormat | null)[]> {
  if (paths.length === 0) {
    return [];
  }

  try {
    const results = await readClipFormatsNative(paths);

    return paths.map((_path, index) => toClipFormat(results[index]));
  } catch {
    return paths.map(() => null);
  }
}
