import ReactNativeBlobUtil from 'react-native-blob-util';

const { fs } = ReactNativeBlobUtil;

const DOCUMENT_DIR = fs.dirs.DocumentDir;

export function resolveDocumentPath(...segments: string[]): string {
  return [DOCUMENT_DIR, ...segments].join('/');
}

export const RECORDINGS_DIR_NAME = 'recordings';

export const RECORDINGS_DIR = resolveDocumentPath(RECORDINGS_DIR_NAME);

export async function ensureDirectory(path: string): Promise<void> {
  if (!(await fs.exists(path))) {
    await fs.mkdir(path);
  }
}

export async function copyDocumentFile(sourcePath: string, destinationPath: string): Promise<void> {
  await fs.cp(sourcePath, destinationPath);
}

export async function moveDocumentFile(sourcePath: string, destinationPath: string): Promise<void> {
  await fs.mv(sourcePath, destinationPath);
}

export async function documentFileExists(path: string): Promise<boolean> {
  return fs.exists(path);
}

async function deleteDocumentFile(path: string): Promise<void> {
  await fs.unlink(path);
}

export function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function removeFileIfPresent(path: string): Promise<void> {
  if (await documentFileExists(path)) {
    await deleteDocumentFile(path);
  }
}

export async function removeFileQuietly(path: string): Promise<void> {
  try {
    await removeFileIfPresent(path);
  } catch {
    return;
  }
}
