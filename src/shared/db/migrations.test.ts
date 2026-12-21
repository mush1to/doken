import { describe, expect, it } from '@jest/globals';
import type { NitroSQLiteConnection } from 'react-native-nitro-sqlite';
import { applyMigrations } from './migrations';

type FakeTransaction = {
  execute: (statement: string) => void;
};

function createConnection(userVersion: unknown): {
  connection: NitroSQLiteConnection;
  executed: string[];
} {
  const executed: string[] = [];
  const connection = {
    execute: () => ({ results: [{ user_version: userVersion }] }),
    transaction: async (run: (transaction: FakeTransaction) => void) => {
      run({
        execute: (statement: string) => {
          executed.push(statement);
        },
      });
    },
  } as unknown as NitroSQLiteConnection;

  return { connection, executed };
}

describe('マイグレーションの版検証', () => {
  it('未適用の DB は先頭のマイグレーションを実行して版を1にする', async () => {
    const { connection, executed } = createConnection(0);

    await expect(applyMigrations(connection)).resolves.toBeUndefined();
    expect(executed).toContain('PRAGMA user_version = 1');
    expect(executed.some((statement) => statement.includes('CREATE TABLE days'))).toBe(true);
  });

  it('適用済みの版より新しい DB は失敗する', async () => {
    const { connection, executed } = createConnection(Number.MAX_SAFE_INTEGER);

    await expect(applyMigrations(connection)).rejects.toThrow('Unsupported database version');
    expect(executed).toEqual([]);
  });

  it('負の版と整数でない版は失敗する', async () => {
    await expect(applyMigrations(createConnection(-1).connection)).rejects.toThrow(
      'Unsupported database version',
    );
    await expect(applyMigrations(createConnection(1.5).connection)).rejects.toThrow(
      'Unsupported database version',
    );
  });

  it('版が数値でない DB は 0 として扱わず失敗する', async () => {
    const { connection, executed } = createConnection('1');

    await expect(applyMigrations(connection)).rejects.toThrow(
      'Unexpected value in column user_version',
    );
    expect(executed).toEqual([]);
  });
});
