import type { CameraVideoOutput, Recorder } from 'react-native-vision-camera';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

export type VideoRecording = {
  filePath: string;
  startedAt: number;
  durationMs: number;
};

type StopOptions = {
  discard?: boolean;
};

type Params = {
  videoOutput: CameraVideoOutput;
  canRecord: boolean;
  isFocused: boolean;
  onFinished: (recording: VideoRecording) => void;
  onError: () => void;
};

export function useVideoRecorder({
  videoOutput,
  canRecord,
  isFocused,
  onFinished,
  onError,
}: Params) {
  const [isRecording, setIsRecording] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [acceptedUnlimited, setAcceptedUnlimited] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const mountedRef = useRef(true);
  const isFocusedRef = useRef(isFocused);
  const appStateRef = useRef(AppState.currentState);
  const startingRef = useRef(false);
  const stoppingRef = useRef(false);
  const activeRef = useRef(false);
  const discardRef = useRef(false);
  const recorderRef = useRef<Recorder | null>(null);
  const startedAtRef = useRef(0);
  const recordedDurationRef = useRef(0);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onFinishedRef = useRef(onFinished);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const clearElapsedTimer = useCallback(() => {
    if (elapsedTimerRef.current !== null) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    activeRef.current = false;
    stoppingRef.current = false;
    recorderRef.current = null;
    recordedDurationRef.current = 0;
    clearElapsedTimer();
    setIsRecording(false);
    setAcceptedUnlimited(false);
    setElapsedMs(0);
  }, [clearElapsedTimer]);

  const cancelRecorder = useCallback(async (recorder: Recorder) => {
    try {
      await recorder.cancelRecording();
    } catch {
      return;
    }
  }, []);

  const canStartRecording = useCallback(
    () =>
      mountedRef.current &&
      isFocusedRef.current &&
      appStateRef.current === 'active' &&
      !discardRef.current,
    [],
  );

  const finish = useCallback(
    (filePath: string, mediaDuration: number) => {
      if (!activeRef.current) {
        return;
      }

      const startedAt = startedAtRef.current;
      const recordedDuration = mediaDuration > 0 ? mediaDuration : recordedDurationRef.current;
      const durationMs =
        recordedDuration > 0 ? Math.round(recordedDuration * 1000) : Date.now() - startedAt;
      const shouldDiscard = discardRef.current;

      reset();

      if (!shouldDiscard && mountedRef.current) {
        onFinishedRef.current({ filePath, startedAt, durationMs });
      }
    },
    [reset],
  );

  const stop = useCallback(
    async (options: StopOptions = {}) => {
      if (options.discard === true) {
        discardRef.current = true;
        clearElapsedTimer();
        setIsRecording(false);
        setElapsedMs(0);
      }

      const recorder = recorderRef.current;

      if (recorder === null || !activeRef.current || stoppingRef.current) {
        return;
      }

      stoppingRef.current = true;

      if (options.discard === true) {
        await cancelRecorder(recorder);
        reset();

        return;
      }

      try {
        await recorder.stopRecording();
      } catch {
        stoppingRef.current = false;
        await cancelRecorder(recorder);
        reset();
        onErrorRef.current();
      }
    },
    [cancelRecorder, clearElapsedTimer, reset],
  );

  const start = useCallback(
    async (maxDurationSeconds?: number) => {
      if (activeRef.current || startingRef.current || !canRecord) {
        return;
      }

      startingRef.current = true;
      setIsStarting(true);
      setAcceptedUnlimited(maxDurationSeconds === undefined);

      try {
        const recorder = await videoOutput.createRecorder(
          maxDurationSeconds === undefined ? {} : { maxDuration: maxDurationSeconds },
        );

        if (!canStartRecording()) {
          await cancelRecorder(recorder);
          return;
        }

        recorderRef.current = recorder;
        discardRef.current = false;
        activeRef.current = true;
        stoppingRef.current = false;
        startedAtRef.current = Date.now();
        recordedDurationRef.current = 0;
        setElapsedMs(0);
        setIsRecording(true);

        elapsedTimerRef.current = setInterval(() => {
          recordedDurationRef.current = recorder.recordedDuration;
          setElapsedMs(Date.now() - startedAtRef.current);
        }, 100);

        await recorder.startRecording(
          (filePath) => finish(filePath, recorder.recordedDuration),
          () => {
            reset();
            onErrorRef.current();
          },
        );

        if (!canStartRecording()) {
          reset();
          await cancelRecorder(recorder);
        }
      } catch {
        const recorder = recorderRef.current;

        if (recorder !== null) {
          await cancelRecorder(recorder);
        }

        reset();
        onErrorRef.current();
      } finally {
        startingRef.current = false;
        setIsStarting(false);
      }
    },
    [canRecord, canStartRecording, cancelRecorder, finish, reset, videoOutput],
  );

  useEffect(() => {
    isFocusedRef.current = isFocused;

    if (!isFocused) {
      void stop();
    }
  }, [isFocused, stop]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      appStateRef.current = state;

      if (state !== 'active') {
        void stop();
      }
    });

    return () => subscription.remove();
  }, [stop]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      void stop({ discard: true });
    };
  }, [stop]);

  return { isRecording, isStarting, acceptedUnlimited, elapsedMs, start, stop };
}
