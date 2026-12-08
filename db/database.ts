import { open, type NitroSQLiteConnection } from "react-native-nitro-sqlite";
import { applyMigrations } from "./migrations";

export const DATABASE_NAME = "doken.db";

export function openDatabase(): NitroSQLiteConnection {
  return open({ name: DATABASE_NAME });
}

export function closeDatabase(connection: NitroSQLiteConnection): void {
  connection.close();
}

let databasePromise: Promise<NitroSQLiteConnection> | undefined;

async function initializeDatabase(): Promise<NitroSQLiteConnection> {
  const connection = openDatabase();

  connection.execute("PRAGMA foreign_keys = ON");
  await applyMigrations(connection);

  return connection;
}

export function getDatabase(): Promise<NitroSQLiteConnection> {
  databasePromise ??= initializeDatabase();

  return databasePromise;
}
