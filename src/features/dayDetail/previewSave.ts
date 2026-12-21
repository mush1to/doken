import type { Recording } from '../../shared/db/daysRepository';
import type { SaveRecordingInput } from '../../shared/storage/recordings';
import type { PreviewParams } from '../../shared/types/navigation';
import { normalizeComment } from '../../shared/comment';

export type PreviewSaveStatus = 'idle' | 'saving' | 'saved';

type PreviewControllerDeps = {
  save: (input: SaveRecordingInput) => Promise<Recording>;
  removeSource: (sourceUri: string) => Promise<void>;
  onStatusChange: (status: PreviewSaveStatus) => void;
  onFailed: (error: unknown) => void;
  onDiscard: () => void;
};

export type PreviewController = {
  save: (input: SaveRecordingInput) => Promise<void>;
  discard: (sourceUri: string) => void;
};

export function buildSaveRecordingInput(
  params: PreviewParams,
  comment: string,
): SaveRecordingInput {
  return {
    sourceUri: params.uri,
    startedAt: params.startedAt,
    durationMs: params.durationMs,
    comment: normalizeComment(comment),
  };
}

export function createPreviewController(deps: PreviewControllerDeps): PreviewController {
  let status: PreviewSaveStatus = 'idle';
  let discarded = false;

  const setStatus = (next: PreviewSaveStatus) => {
    status = next;
    deps.onStatusChange(next);
  };

  return {
    async save(input) {
      if (status !== 'idle' || discarded) {
        return;
      }

      setStatus('saving');

      try {
        await deps.save(input);
        setStatus('saved');
      } catch (error) {
        setStatus('idle');
        deps.onFailed(error);
      }
    },

    discard(sourceUri) {
      if (status === 'saving' || discarded) {
        return;
      }

      discarded = true;

      if (status !== 'saved') {
        void deps.removeSource(sourceUri).catch(() => undefined);
      }

      deps.onDiscard();
    },
  };
}
