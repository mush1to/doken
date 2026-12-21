import { resolveDocumentPath } from '../../shared/storage/files';

export const EXPORTS_DIR_NAME = 'exports';

export function resolveExportsDirectory(): string {
  return resolveDocumentPath(EXPORTS_DIR_NAME);
}

const EXPORT_PART_SUFFIX = '.part';

const EXPORT_CLAIM_SUFFIX = '.claim';

const EXPORT_INTERMEDIATE_SUFFIX = '.encoded.mp4';

const EXPORT_LEFTOVER_SUFFIXES: readonly string[] = [
  EXPORT_PART_SUFFIX,
  EXPORT_CLAIM_SUFFIX,
  EXPORT_INTERMEDIATE_SUFFIX,
];

export type ExportLeftoverDeps = {
  exportsDir: string;
  exists: (path: string) => Promise<boolean>;
  list: (path: string) => Promise<readonly string[]>;
  remove: (path: string) => Promise<void>;
};

function isExportLeftoverName(name: string): boolean {
  const lower = name.toLowerCase();

  return EXPORT_LEFTOVER_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

function selectExportLeftovers(names: readonly string[]): string[] {
  return names.filter((name) => isExportLeftoverName(name));
}

function joinPath(directory: string, name: string): string {
  return `${directory.replace(/\/+$/, '')}/${name}`;
}

async function removeExportNames(
  deps: ExportLeftoverDeps,
  names: readonly string[],
): Promise<void> {
  for (const name of names) {
    try {
      await deps.remove(joinPath(deps.exportsDir, name));
    } catch {
      continue;
    }
  }
}

export async function removeExportLeftovers(deps: ExportLeftoverDeps): Promise<void> {
  if (!(await deps.exists(deps.exportsDir))) {
    return;
  }

  await removeExportNames(deps, selectExportLeftovers(await deps.list(deps.exportsDir)));
}

export async function removeAllExportFiles(deps: ExportLeftoverDeps): Promise<void> {
  if (!(await deps.exists(deps.exportsDir))) {
    return;
  }

  await removeExportNames(deps, await deps.list(deps.exportsDir));
}
