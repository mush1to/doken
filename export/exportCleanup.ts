import type { ExportLeftoverDeps } from './exportLeftovers';
import { removeExportLeftovers, resolveExportsDirectory } from './exportLeftovers';
import type { ExportLeftoverResult } from './exportLeftovers';
import ReactNativeBlobUtil from 'react-native-blob-util';

const { fs } = ReactNativeBlobUtil;

export function createBlobLeftoverDeps(exportsDir: string): ExportLeftoverDeps {
  return {
    exportsDir,
    exists: (path) => fs.exists(path),
    list: (path) => fs.ls(path),
    remove: async (path) => {
      await fs.unlink(path);
    },
  };
}

export function cleanupExportLeftovers(): Promise<ExportLeftoverResult> {
  return removeExportLeftovers(createBlobLeftoverDeps(resolveExportsDirectory()));
}
