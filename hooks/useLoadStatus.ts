import { useCallback, useRef, useState } from 'react';

export type LoadStatus = 'loading' | 'ready' | 'error';

export function useLoadStatus(): {
  status: LoadStatus;
  claimRequest: () => number;
  isCurrentRequest: (request: number) => boolean;
  markLoading: () => void;
  markReady: () => void;
  markError: () => void;
} {
  const [status, setStatus] = useState<LoadStatus>('loading');
  const requestRef = useRef(0);

  const claimRequest = useCallback(() => {
    const request = requestRef.current + 1;

    requestRef.current = request;

    return request;
  }, []);

  const isCurrentRequest = useCallback(
    (request: number) => requestRef.current === request,
    [],
  );
  const markLoading = useCallback(() => setStatus('loading'), []);
  const markReady = useCallback(() => setStatus('ready'), []);
  const markError = useCallback(() => setStatus('error'), []);

  return { status, claimRequest, isCurrentRequest, markLoading, markReady, markError };
}
