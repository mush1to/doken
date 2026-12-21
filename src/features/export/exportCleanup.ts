import type { ExportLeftoverDeps } from './exportLeftovers';
import {
  removeAllExportFiles,
  removeExportLeftovers,
  resolveExportsDirectory,
} from './exportLeftovers';
import ReactNativeBlobUtil from 'react-native-blob-util';

const { fs } = ReactNativeBlobUtil;

function createBlobLeftoverDeps(exportsDir: string): ExportLeftoverDeps {
  return {
    exportsDir,
    exists: (path) => fs.exists(path),
    list: (path) => fs.ls(path),
    remove: async (path) => {
      await fs.unlink(path);
    },
  };
}

export function cleanupExportLeftovers(): Promise<void> {
  return removeExportLeftovers(createBlobLeftoverDeps(resolveExportsDirectory()));
}

export function cleanupExportsOnLaunch(): Promise<void> {
  return removeAllExportFiles(createBlobLeftoverDeps(resolveExportsDirectory()));
}
