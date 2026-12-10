import type { ExportLeftoverDeps } from './exportLeftovers';
import { removeExportLeftovers } from './exportLeftovers';
import type { ExportLeftoverResult } from './exportLeftovers';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { EXPORTS_DIR_NAME } from './exportLeftovers';
import { resolveDocumentPath } from '../storage/files';

const { fs } = ReactNativeBlobUtil;

export function resolveExportsDirectory(): string {
  return resolveDocumentPath(EXPORTS_DIR_NAME);
}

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
