import ReactNativeBlobUtil from "react-native-blob-util";

const { fs } = ReactNativeBlobUtil;

export const DOCUMENT_DIR = fs.dirs.DocumentDir;

export function resolveDocumentPath(...segments: string[]): string {
  return [DOCUMENT_DIR, ...segments].join("/");
}

export const RECORDINGS_DIR_NAME = "recordings";

export const RECORDINGS_DIR = resolveDocumentPath(RECORDINGS_DIR_NAME);

export type DocumentFileEncoding = "utf8" | "base64";

export async function ensureDirectory(path: string): Promise<void> {
  if (!(await fs.exists(path))) {
    await fs.mkdir(path);
  }
}

export async function writeDocumentFile(
  path: string,
  contents: string,
  encoding: DocumentFileEncoding = "utf8",
): Promise<void> {
  await fs.writeFile(path, contents, encoding);
}

export async function copyDocumentFile(
  sourcePath: string,
  destinationPath: string,
): Promise<void> {
  await fs.cp(sourcePath, destinationPath);
}

export async function readDocumentFile(
  path: string,
  encoding: DocumentFileEncoding = "utf8",
): Promise<string> {
  return fs.readFile(path, encoding);
}

export async function documentFileExists(path: string): Promise<boolean> {
  return fs.exists(path);
}

export async function deleteDocumentFile(path: string): Promise<void> {
  await fs.unlink(path);
}
