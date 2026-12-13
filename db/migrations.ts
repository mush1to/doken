import type { NitroSQLiteConnection, Transaction } from 'react-native-nitro-sqlite';
import { readNumber } from './sqliteRows';

type Migration = (transaction: Transaction) => void;

const VERSION_1_STATEMENTS = [
  `CREATE TABLE days (
    id TEXT PRIMARY KEY NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE recordings (
    id TEXT PRIMARY KEY NOT NULL,
    day_id TEXT NOT NULL REFERENCES days (id) ON DELETE CASCADE,
    started_at INTEGER NOT NULL,
    hour INTEGER NOT NULL CHECK (hour BETWEEN 0 AND 23),
    duration_ms INTEGER NOT NULL CHECK (duration_ms >= 0),
    comment TEXT NOT NULL DEFAULT '',
    file_name TEXT NOT NULL,
    is_muted INTEGER NOT NULL DEFAULT 0 CHECK (is_muted IN (0, 1)),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX recordings_day_started_at ON recordings (day_id, started_at)`,
];

const MIGRATIONS: readonly Migration[] = [
  (transaction) => {
    for (const statement of VERSION_1_STATEMENTS) {
      transaction.execute(statement);
    }
  },
];

function readUserVersion(connection: NitroSQLiteConnection): number {
  const [row] = connection.execute('PRAGMA user_version').results;

  return readNumber(row, 'user_version');
}

export async function applyMigrations(connection: NitroSQLiteConnection): Promise<void> {
  const appliedVersion = readUserVersion(connection);

  if (
    !Number.isInteger(appliedVersion) ||
    appliedVersion < 0 ||
    appliedVersion > MIGRATIONS.length
  ) {
    throw new Error(`Unsupported database version: ${appliedVersion}`);
  }

  for (let version = appliedVersion; version < MIGRATIONS.length; version += 1) {
    await connection.transaction(async (transaction) => {
      MIGRATIONS[version](transaction);
      transaction.execute(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
