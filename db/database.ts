import { open, type NitroSQLiteConnection } from "react-native-nitro-sqlite";

export const DATABASE_NAME = "doken.db";

export function openDatabase(): NitroSQLiteConnection {
  return open({ name: DATABASE_NAME });
}

export function closeDatabase(connection: NitroSQLiteConnection): void {
  connection.close();
}
