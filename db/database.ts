import { open, type NitroSQLiteConnection } from "react-native-nitro-sqlite";
import { applyMigrations } from "./migrations";

export const DATABASE_NAME = "doken.db";

function closeQuietly(connection: NitroSQLiteConnection): void {
  try {
    connection.close();
  } catch {
    return;
  }
}

export function openDatabase(): NitroSQLiteConnection {
  const connection = open({ name: DATABASE_NAME });

  try {
    connection.execute("PRAGMA foreign_keys = ON");
  } catch (error) {
    closeQuietly(connection);

    throw error;
  }

  return connection;
}

export function closeDatabase(connection: NitroSQLiteConnection): void {
  connection.close();
}

let databasePromise: Promise<NitroSQLiteConnection> | undefined;

async function initializeDatabase(): Promise<NitroSQLiteConnection> {
  const connection = openDatabase();

  try {
    await applyMigrations(connection);
  } catch (error) {
    closeQuietly(connection);

    throw error;
  }

  return connection;
}

export async function getDatabase(): Promise<NitroSQLiteConnection> {
  databasePromise ??= initializeDatabase();

  const pending = databasePromise;

  try {
    return await pending;
  } catch (error) {
    if (databasePromise === pending) {
      databasePromise = undefined;
    }

    throw error;
  }
}
