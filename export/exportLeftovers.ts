export const EXPORTS_DIR_NAME = 'exports';

export const EXPORT_PART_SUFFIX = '.part';

export const EXPORT_CLAIM_SUFFIX = '.claim';

export const EXPORT_INTERMEDIATE_SUFFIX = '.encoded.mp4';

export type ExportLeftoverDeps = {
  exportsDir: string;
  exists: (path: string) => Promise<boolean>;
  list: (path: string) => Promise<readonly string[]>;
  remove: (path: string) => Promise<void>;
};

export type ExportLeftoverResult = {
  removed: string[];
  failures: string[];
};

function isExportLeftoverName(name: string): boolean {
  const lower = name.toLowerCase();

  if (lower.endsWith(EXPORT_PART_SUFFIX) || lower.endsWith(EXPORT_CLAIM_SUFFIX)) {
    return true;
  }

  return lower.endsWith(EXPORT_INTERMEDIATE_SUFFIX);
}

function selectExportLeftovers(names: readonly string[]): string[] {
  return names.filter((name) => isExportLeftoverName(name));
}

function joinPath(directory: string, name: string): string {
  return `${directory.replace(/\/+$/, '')}/${name}`;
}

export async function removeExportLeftovers(
  deps: ExportLeftoverDeps,
): Promise<ExportLeftoverResult> {
  const removed: string[] = [];
  const failures: string[] = [];

  if (!(await deps.exists(deps.exportsDir))) {
    return { removed, failures };
  }

  const names = selectExportLeftovers(await deps.list(deps.exportsDir));

  for (const name of names) {
    const path = joinPath(deps.exportsDir, name);

    try {
      await deps.remove(path);
      removed.push(path);
    } catch {
      failures.push(path);
    }
  }

  return { removed, failures };
}
