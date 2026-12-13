import { useCallback, useRef, useState } from 'react';

export type LoadStatus = 'loading' | 'ready' | 'error';

export type LoadOptions<T> = {
  load: () => Promise<T>;
  apply: (value: T) => void;
  before?: () => void;
};

export type RunLoad = <T>(options: LoadOptions<T>) => Promise<void>;

export function useLoadStatus(): {
  status: LoadStatus;
  runLoad: RunLoad;
  markError: () => void;
} {
  const [status, setStatus] = useState<LoadStatus>('loading');
  const requestRef = useRef(0);

  const runLoad = useCallback<RunLoad>(async ({ load, apply, before }) => {
    const request = requestRef.current + 1;

    requestRef.current = request;
    before?.();
    setStatus('loading');

    try {
      const value = await load();

      if (requestRef.current !== request) {
        return;
      }

      apply(value);
      setStatus('ready');
    } catch {
      if (requestRef.current !== request) {
        return;
      }

      setStatus('error');
    }
  }, []);

  const markError = useCallback(() => {
    requestRef.current += 1;
    setStatus('error');
  }, []);

  return { status, runLoad, markError };
}
