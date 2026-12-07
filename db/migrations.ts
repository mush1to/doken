import type { NitroSQLiteConnection, Transaction } from "react-native-nitro-sqlite";

export type Migration = (transaction: Transaction) => void;

export const MIGRATIONS: readonly Migration[] = [];

function readUserVersion(connection: NitroSQLiteConnection): number {
  const [row] = connection.execute("PRAGMA user_version").results;

  return typeof row?.user_version === "number" ? row.user_version : 0;
}

export async function applyMigrations(connection: NitroSQLiteConnection): Promise<void> {
  const appliedVersion = readUserVersion(connection);

  for (let version = appliedVersion; version < MIGRATIONS.length; version += 1) {
    await connection.transaction(async (transaction) => {
      MIGRATIONS[version](transaction);
      transaction.execute(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
