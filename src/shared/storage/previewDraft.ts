import type { Recording } from '../db/daysRepository';
import type { PreviewParams } from '../types/navigation';
import type { SaveRecordingInput } from './recordings';

type PreviewDraftDeps = {
  read: () => string | undefined;
  write: (value: string) => void;
  clear: () => void;
  resolveKeptPath: (name: string) => string;
  exists: (path: string) => Promise<boolean>;
  move: (sourcePath: string, destinationPath: string) => Promise<void>;
  remove: (path: string) => Promise<void>;
  save: (input: SaveRecordingInput) => Promise<Recording>;
  isSaved: (startedAt: number) => Promise<boolean>;
};

export type PreviewDraft = {
  remember: (params: PreviewParams) => void;
  updateComment: (uri: string, comment: string) => void;
  openSource: (uri: string) => Promise<string | null>;
  save: (input: SaveRecordingInput) => Promise<Recording>;
  discard: (uri: string) => Promise<void>;
  restore: () => Promise<PreviewParams | null>;
};

function readFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parsePreviewParams(raw: string | undefined): PreviewParams | null {
  if (raw === undefined) {
    return null;
  }

  let parsed: Partial<Record<keyof PreviewParams, unknown>> | null;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  const uri = parsed?.uri;
  const startedAt = readFiniteNumber(parsed?.startedAt);
  const durationMs = readFiniteNumber(parsed?.durationMs);

  if (typeof uri !== 'string' || startedAt === null || durationMs === null) {
    return null;
  }

  return {
    uri,
    startedAt,
    durationMs,
    comment: typeof parsed?.comment === 'string' ? parsed.comment : '',
    width: readFiniteNumber(parsed?.width) ?? 0,
    height: readFiniteNumber(parsed?.height) ?? 0,
    fps: readFiniteNumber(parsed?.fps) ?? 0,
  };
}

function getSourceName(uri: string): string {
  return uri.slice(uri.lastIndexOf('/') + 1);
}

export function createPreviewDraft(deps: PreviewDraftDeps): PreviewDraft {
  const pendingSources = new Map<string, Promise<string | null>>();
  let activeSave: Promise<unknown> = Promise.resolve();

  const read = () => parsePreviewParams(deps.read());

  const readMatching = (uri: string) => {
    const params = read();

    return params !== null && getSourceName(params.uri) === getSourceName(uri) ? params : null;
  };

  const clear = (uri: string) => {
    if (readMatching(uri) !== null) {
      deps.clear();
    }
  };

  const keepSource = async (uri: string): Promise<string | null> => {
    const name = getSourceName(uri);

    if (name.length === 0) {
      return null;
    }

    const keptPath = deps.resolveKeptPath(name);
    const keptUri = `file://${keptPath}`;

    if (await deps.exists(keptPath)) {
      return keptUri;
    }

    if (!(await deps.exists(uri))) {
      return null;
    }

    await deps.move(uri, keptPath);

    return keptUri;
  };

  const openSource = (uri: string): Promise<string | null> => {
    const name = getSourceName(uri);
    const pending = pendingSources.get(name);

    if (pending !== undefined) {
      return pending;
    }

    const task = keepSource(uri)
      .catch(() => uri)
      .then((source) => {
        pendingSources.delete(name);

        if (source === null) {
          clear(uri);
        }

        return source;
      });

    pendingSources.set(name, task);

    return task;
  };

  const discard = async (uri: string): Promise<void> => {
    const name = getSourceName(uri);

    clear(uri);
    await pendingSources.get(name);
    await deps.remove(deps.resolveKeptPath(name));
    await deps.remove(uri);
  };

  return {
    remember(params) {
      deps.write(JSON.stringify(params));
    },

    updateComment(uri, comment) {
      const params = readMatching(uri);

      if (params !== null) {
        deps.write(JSON.stringify({ ...params, comment }));
      }
    },

    openSource,

    save(input) {
      const task = deps.save(input).then((recording) => {
        void discard(input.sourceUri).catch(() => undefined);

        return recording;
      });

      activeSave = task.catch(() => undefined);

      return task;
    },

    discard,

    async restore() {
      await activeSave;

      const params = read();

      if (params === null) {
        return null;
      }

      if (await deps.isSaved(params.startedAt).catch(() => false)) {
        await discard(params.uri);

        return null;
      }

      await openSource(params.uri);

      return read();
    },
  };
}
