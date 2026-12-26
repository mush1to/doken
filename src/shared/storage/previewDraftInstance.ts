import { createMMKV, type MMKV } from 'react-native-mmkv';
import { getLocalDayId } from '../db/dates';
import { listRecordings } from '../db/daysRepository';
import {
  documentFileExists,
  ensureDirectory,
  moveDocumentFile,
  removeFileQuietly,
  resolveDocumentPath,
} from './files';
import { createPreviewDraft, type PreviewDraft } from './previewDraft';
import { saveRecordingOnce } from './recordings';

const PREVIEW_DRAFT_STORAGE_ID = 'doken.preview';

const PREVIEW_DRAFT_KEY = 'preview.draft';

const PREVIEW_DIR = resolveDocumentPath('preview');

let draftStorage: MMKV | undefined;

let draft: PreviewDraft | undefined;

function getDraftStorage(): MMKV {
  draftStorage ??= createMMKV({ id: PREVIEW_DRAFT_STORAGE_ID });

  return draftStorage;
}

export function getPreviewDraft(): PreviewDraft {
  draft ??= createPreviewDraft({
    read: () => getDraftStorage().getString(PREVIEW_DRAFT_KEY),
    write: (value) => {
      getDraftStorage().set(PREVIEW_DRAFT_KEY, value);
    },
    clear: () => {
      getDraftStorage().remove(PREVIEW_DRAFT_KEY);
    },
    resolveKeptPath: (name) => `${PREVIEW_DIR}/${name}`,
    exists: documentFileExists,
    move: async (sourcePath, destinationPath) => {
      await ensureDirectory(PREVIEW_DIR);
      await moveDocumentFile(sourcePath, destinationPath);
    },
    remove: removeFileQuietly,
    save: saveRecordingOnce,
    isSaved: async (startedAt) => {
      const recordings = await listRecordings(getLocalDayId(startedAt));

      return recordings.some((recording) => recording.startedAt === startedAt);
    },
  });

  return draft;
}
