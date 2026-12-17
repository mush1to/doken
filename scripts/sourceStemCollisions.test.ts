/// <reference types="node" />
import { describe, expect, it } from '@jest/globals';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const SKIPPED_DIRECTORIES = new Set(['.git', 'build', 'node_modules', 'Pods']);
const DATA_EXTENSION = '.json';
const CODE_EXTENSIONS = new Set(['.ts', '.tsx']);

function collectStems(dir: string, stems: Map<string, Set<string>>): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const entryPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) {
        collectStems(entryPath, stems);
      }

      continue;
    }

    const extension = path.extname(entry.name);

    if (extension !== DATA_EXTENSION && !CODE_EXTENSIONS.has(extension)) {
      continue;
    }

    const stem = entryPath.slice(0, entryPath.length - extension.length);
    const extensions = stems.get(stem) ?? new Set<string>();

    extensions.add(extension);
    stems.set(stem, extensions);
  }
}

function findCollisions(stems: Map<string, Set<string>>): string[] {
  return [...stems]
    .filter(
      ([, extensions]) =>
        extensions.has(DATA_EXTENSION) &&
        [...extensions].some((extension) => CODE_EXTENSIONS.has(extension)),
    )
    .map(
      ([stem, extensions]) => path.relative(ROOT, stem) + ' (' + [...extensions].join(', ') + ')',
    );
}

describe('モジュール解決', () => {
  it('同じディレクトリに .json と .ts/.tsx のベース名衝突が無い', () => {
    const stems = new Map<string, Set<string>>();

    collectStems(ROOT, stems);

    expect(findCollisions(stems)).toEqual([]);
  });
});
