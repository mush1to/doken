import type { ExportJournal } from './exportJournal';
import { createExportJournal } from './exportJournal';
import { createMMKV, type MMKV } from 'react-native-mmkv';

const EXPORT_JOURNAL_STORAGE_ID = 'doken.export';

const EXPORT_JOURNAL_KEY = 'export.job';

const EXPORT_LAST_FAILURE_KEY = 'export.lastFailureReason';

let journalStorage: MMKV | undefined;

let journal: ExportJournal | undefined;

function getJournalStorage(): MMKV {
  journalStorage ??= createMMKV({ id: EXPORT_JOURNAL_STORAGE_ID });

  return journalStorage;
}

export function getExportJournal(): ExportJournal {
  journal ??= createExportJournal({
    read: () => getJournalStorage().getString(EXPORT_JOURNAL_KEY),
    write: (value) => {
      getJournalStorage().set(EXPORT_JOURNAL_KEY, value);
    },
    clear: () => {
      getJournalStorage().remove(EXPORT_JOURNAL_KEY);
    },
  });

  return journal;
}

export function saveLastFailureReason(reason: string): void {
  if (reason.length === 0) {
    return;
  }

  getJournalStorage().set(EXPORT_LAST_FAILURE_KEY, reason);
}

export function readLastFailureReason(): string | null {
  const stored = getJournalStorage().getString(EXPORT_LAST_FAILURE_KEY);

  return stored === undefined || stored.length === 0 ? null : stored;
}
