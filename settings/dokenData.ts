import type { DocumentPickerResponse } from '@react-native-documents/picker';
import type { SaveFileResult } from '../modules/doken-save/src';

import {
  errorCodes,
  isErrorWithCode,
  keepLocalCopy,
  pick,
  types,
} from '@react-native-documents/picker';
import ReactNativeBlobUtil from 'react-native-blob-util';
import NativeDokenSave from '../modules/doken-save/src/NativeDokenSave';
import { saveFile } from '../modules/doken-save/src';
import { removeFileQuietly } from '../storage/files';
import { exportDoken, importDoken } from '../db/dokenFile';
import {
  buildDokenFileName,
  describeDokenDataError,
  describeDokenImportResult,
  DOKEN_FILE_EXTENSION,
  DOKEN_SAVE_MIME_TYPE,
  DokenImportFileTypeError,
  readDokenSaveError,
  readDokenSaveNotice,
  toDokenPercent,
  type DokenDataMode,
} from './dokenDataCopy';

const { fs } = ReactNativeBlobUtil;

const FILE_URI_PREFIX = 'file://';
const SHARE_COPY_DIRECTORY_SEGMENT = '/doken-save/';

export type DokenSaveFn = (sourcePath: string, fileName: string) => Promise<SaveFileResult>;

export type DokenDataFlow = {
  onMode: (mode: DokenDataMode) => void;
  onPercent: (percent: number) => void;
  onAlert: (title: string, message: string) => void;
  release: () => void;
};

export async function runDokenExportFlow(
  save: DokenSaveFn,
  flow: DokenDataFlow,
): Promise<void> {
  const fileName = buildDokenFileName(new Date());
  const destinationPath = createDokenExportCachePath();
  let shareUri = '';

  flow.onMode('exporting');
  flow.onPercent(0);

  try {
    const result = await exportDoken({
      destinationPath,
      onProgress: (progress) => flow.onPercent(toDokenPercent(progress)),
    });

    flow.onMode('saving');

    try {
      const saveResult = await save(destinationPath, fileName);
      shareUri = saveResult.uri;

      const notice = readDokenSaveNotice(saveResult, fileName, result);

      flow.onAlert(notice.title, notice.message);
    } catch (error) {
      flow.onAlert('保存できませんでした', readDokenSaveError(error));
    }
  } catch (error) {
    flow.onAlert('書き出しに失敗しました', describeDokenDataError(error));
  } finally {
    try {
      await removeDokenShareCopy(shareUri);
      await removeDokenTempFile(destinationPath);
    } finally {
      flow.release();
      flow.onMode('idle');
      flow.onPercent(0);
    }
  }
}

export async function runDokenImportFlow(flow: DokenDataFlow): Promise<void> {
  flow.onMode('picking');
  flow.onPercent(0);

  let sourcePath: string | null = null;

  try {
    const pickedPath = await pickDokenImportFile();

    if (pickedPath === null) {
      return;
    }

    sourcePath = pickedPath;
    flow.onMode('importing');

    const result = await importDoken({
      sourcePath,
      onProgress: (progress) => flow.onPercent(toDokenPercent(progress)),
    });

    flow.onAlert('取り込みました', describeDokenImportResult(result));
  } catch (error) {
    flow.onAlert('取り込みに失敗しました', describeDokenDataError(error));
  } finally {
    try {
      if (sourcePath !== null) {
        await removeDokenTempFile(sourcePath);
      }
    } finally {
      flow.release();
      flow.onMode('idle');
      flow.onPercent(0);
    }
  }
}

function createOperationSuffix(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createDokenExportCachePath(): string {
  return `${fs.dirs.CacheDir}/doken-export-${createOperationSuffix()}${DOKEN_FILE_EXTENSION}`;
}

export function readDokenSaveFn(): DokenSaveFn | null {
  return NativeDokenSave == null ? null : saveDokenFile;
}

export function saveDokenFile(sourcePath: string, fileName: string): Promise<SaveFileResult> {
  return saveFile({ sourcePath, fileName, mimeType: DOKEN_SAVE_MIME_TYPE });
}

export async function removeDokenTempFile(path: string): Promise<void> {
  await removeFileQuietly(path);
}

function readFileUrlPath(uri: string): string | null {
  if (!uri.startsWith(FILE_URI_PREFIX)) {
    return null;
  }

  try {
    const path = decodeURIComponent(uri.slice(FILE_URI_PREFIX.length));

    return path.startsWith('/') ? path : null;
  } catch {
    return null;
  }
}

export async function removeDokenShareCopy(uri: string): Promise<void> {
  const path = readFileUrlPath(uri);

  if (path === null || !path.includes(SHARE_COPY_DIRECTORY_SEGMENT)) {
    return;
  }

  await removeDokenTempFile(path);
}

async function pickDokenDocument(): Promise<DocumentPickerResponse | null> {
  try {
    const picked = await pick({ type: [types.allFiles] });

    return picked[0];
  } catch (error) {
    if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) {
      return null;
    }

    throw error;
  }
}

export async function pickDokenImportFile(): Promise<string | null> {
  const document = await pickDokenDocument();

  if (document === null) {
    return null;
  }

  if (document.name === null || !document.name.toLowerCase().endsWith(DOKEN_FILE_EXTENSION)) {
    throw new DokenImportFileTypeError();
  }

  const copyName = `doken-import-${createOperationSuffix()}${DOKEN_FILE_EXTENSION}`;
  const copies = await keepLocalCopy({
    destination: 'cachesDirectory',
    files: [{ uri: document.uri, fileName: copyName }],
  });
  const copy = copies[0];

  if (copy.status !== 'success') {
    throw new Error(copy.copyError);
  }

  const copyPath = readFileUrlPath(copy.localUri);

  if (copyPath === null) {
    throw new Error('The local copy path is not an absolute file path.');
  }

  if (!copyPath.endsWith(`/${copyName}`)) {
    if (copyPath.startsWith(`${fs.dirs.CacheDir}/`)) {
      await removeDokenTempFile(copyPath);
    }

    throw new Error('The local copy does not use the file name created for this import.');
  }

  return copyPath;
}
