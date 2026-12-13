import { createRandomSuffix } from '../utils/random';
import { RECORDINGS_DIR_NAME, resolveDocumentPath } from './files';

export const RECORDING_CONTAINER_EXTENSIONS = ['mp4', 'm4v', 'mov', '3gp'] as const;

export type RecordingSourceRejection = 'unsafe-path' | 'unsupported-format';

export type RecordingSource =
  | { ok: true; uri: string }
  | { ok: false; reason: RecordingSourceRejection };

function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);

    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }

  return false;
}

function decodePercentEscapes(value: string): string {
  return value.replace(/%([0-9a-fA-F]{2})/g, (_match: string, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  );
}

function isBasicSegment(segment: string): boolean {
  return segment.length > 0 && segment !== '.' && segment !== '..';
}

function isInsideRecordingDirectory(segments: readonly string[]): boolean {
  return segments.length >= 2 && segments[0] === RECORDINGS_DIR_NAME;
}

function isPlaybackSegment(segment: string): boolean {
  if (!isBasicSegment(segment) || segment.includes('\\') || hasControlCharacter(segment)) {
    return false;
  }

  const decoded = decodePercentEscapes(segment);

  if (decoded === '.' || decoded === '..') {
    return false;
  }

  return !decoded.includes('/') && !decoded.includes('\\') && !hasControlCharacter(decoded);
}

export function createRecordingFileName(startedAt: number, extension: string): string {
  return `${RECORDINGS_DIR_NAME}/${startedAt}-${createRandomSuffix()}.${extension}`;
}

export function getRecordingFileExtension(fileName: string): string {
  const lastSegment = fileName.slice(fileName.lastIndexOf('/') + 1);
  const dotIndex = lastSegment.lastIndexOf('.');

  if (dotIndex <= 0 || dotIndex === lastSegment.length - 1) {
    return '';
  }

  return lastSegment.slice(dotIndex + 1).toLowerCase();
}

export function hasAllowedRecordingExtension(fileName: string): boolean {
  const extension = getRecordingFileExtension(fileName);

  return RECORDING_CONTAINER_EXTENSIONS.some((candidate) => candidate === extension);
}

export function isSafeRecordingFileName(fileName: string): boolean {
  const segments = fileName.split('/');

  return isInsideRecordingDirectory(segments) && segments.every(isBasicSegment);
}

export function resolveRecordingSource(fileName: string): RecordingSource {
  const segments = fileName.split('/');

  if (!isInsideRecordingDirectory(segments) || !segments.every(isPlaybackSegment)) {
    return { ok: false, reason: 'unsafe-path' };
  }

  if (!hasAllowedRecordingExtension(fileName)) {
    return { ok: false, reason: 'unsupported-format' };
  }

  const absolutePath = resolveDocumentPath(...segments);

  return { ok: true, uri: `file://${absolutePath.split('/').map(encodeURIComponent).join('/')}` };
}
