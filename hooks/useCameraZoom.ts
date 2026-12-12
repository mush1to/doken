import type { CameraDevice } from 'react-native-vision-camera';
import type { GestureResponderEvent } from 'react-native';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated } from 'react-native';
import {
  clampZoom,
  classifyZoomFailure,
  formatZoomValue,
  getPinchZoom,
  getZoomBounds,
  type ZoomBounds,
} from '../camera/zoom';

const ZOOM_BADGE_HIDE_DELAY_MS = 900;
const ZOOM_BADGE_FADE_DURATION_MS = 180;

type Params = {
  device: CameraDevice | undefined;
  canZoom: boolean;
  applyZoom: (zoom: number) => Promise<void>;
  readAppliedZoom: () => number | undefined;
  onError: () => void;
};

function getTouchDistance(event: GestureResponderEvent): number | null {
  const touches = event.nativeEvent.touches;

  if (touches.length < 2) {
    return null;
  }

  const [first, second] = touches;
  const dx = first.pageX - second.pageX;
  const dy = first.pageY - second.pageY;

  return Math.sqrt(dx * dx + dy * dy);
}

export function useCameraZoom({
  device,
  canZoom,
  applyZoom,
  readAppliedZoom,
  onError,
}: Params) {
  const [zoom, setZoom] = useState(1);
  const [badgeVisible, setBadgeVisible] = useState(false);

  const zoomRef = useRef(1);
  const pinchStartDistanceRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef(1);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const badgeOpacity = useRef(new Animated.Value(0)).current;
  const applyZoomRef = useRef(applyZoom);
  const readAppliedZoomRef = useRef(readAppliedZoom);
  const onErrorRef = useRef(onError);
  const pendingZoomRef = useRef<number | null>(null);
  const sendingRef = useRef(false);

  const bounds: ZoomBounds = useMemo(() => getZoomBounds(device), [device]);

  useEffect(() => {
    applyZoomRef.current = applyZoom;
    readAppliedZoomRef.current = readAppliedZoom;
    onErrorRef.current = onError;
  }, [applyZoom, onError, readAppliedZoom]);

  const syncAppliedZoom = useCallback(() => {
    const applied = readAppliedZoomRef.current();

    if (applied === undefined || applied === zoomRef.current) {
      return;
    }

    zoomRef.current = applied;
    setZoom(applied);
  }, []);

  const queueZoom = useCallback(() => {
    if (sendingRef.current) {
      return;
    }

    sendingRef.current = true;

    void (async () => {
      try {
        while (pendingZoomRef.current !== null) {
          const target = pendingZoomRef.current;
          pendingZoomRef.current = null;

          try {
            await applyZoomRef.current(target);
          } catch (error) {
            if (classifyZoomFailure(error) === 'cancelled') {
              continue;
            }

            syncAppliedZoom();
            onErrorRef.current();
          }
        }
      } finally {
        sendingRef.current = false;
      }
    })();
  }, [syncAppliedZoom]);

  const requestZoom = useCallback(
    (value: number) => {
      const nextZoom = clampZoom(value, bounds);

      if (nextZoom === zoomRef.current && pendingZoomRef.current === null) {
        return;
      }

      zoomRef.current = nextZoom;
      setZoom(nextZoom);
      pendingZoomRef.current = nextZoom;
      queueZoom();
    },
    [bounds, queueZoom],
  );

  useEffect(() => {
    if (!canZoom || zoomRef.current === 1) {
      return;
    }

    pendingZoomRef.current = zoomRef.current;
    queueZoom();
  }, [canZoom, queueZoom]);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const hideBadgeAfterDelay = useCallback(() => {
    clearHideTimer();
    hideTimerRef.current = setTimeout(() => {
      hideTimerRef.current = null;
      Animated.timing(badgeOpacity, {
        toValue: 0,
        duration: ZOOM_BADGE_FADE_DURATION_MS,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          setBadgeVisible(false);
        }
      });
    }, ZOOM_BADGE_HIDE_DELAY_MS);
  }, [badgeOpacity, clearHideTimer]);

  const showBadge = useCallback(() => {
    clearHideTimer();
    badgeOpacity.setValue(1);
    setBadgeVisible(true);
    hideBadgeAfterDelay();
  }, [badgeOpacity, clearHideTimer, hideBadgeAfterDelay]);

  useEffect(
    () => () => {
      clearHideTimer();
      badgeOpacity.stopAnimation();
    },
    [badgeOpacity, clearHideTimer],
  );

  const shouldHandleZoomGesture = useCallback(
    (event: GestureResponderEvent) => canZoom && event.nativeEvent.touches.length >= 2,
    [canZoom],
  );

  const handleZoomGestureStart = useCallback(
    (event: GestureResponderEvent) => {
      const distance = getTouchDistance(event);

      if (distance === null) {
        pinchStartDistanceRef.current = null;
        return;
      }

      pinchStartDistanceRef.current = distance;
      pinchStartZoomRef.current = zoomRef.current;
      showBadge();
    },
    [showBadge],
  );

  const handleZoomGestureMove = useCallback(
    (event: GestureResponderEvent) => {
      const distance = getTouchDistance(event);

      if (distance === null) {
        return;
      }

      if (pinchStartDistanceRef.current === null) {
        pinchStartDistanceRef.current = distance;
        pinchStartZoomRef.current = zoomRef.current;
      }

      requestZoom(
        getPinchZoom(
          pinchStartZoomRef.current,
          pinchStartDistanceRef.current,
          distance,
          bounds,
        ),
      );
      showBadge();
    },
    [bounds, requestZoom, showBadge],
  );

  const handleZoomGestureEnd = useCallback(() => {
    pinchStartDistanceRef.current = null;
    hideBadgeAfterDelay();
  }, [hideBadgeAfterDelay]);

  const selectZoomPreset = useCallback(
    (preset: number) => {
      requestZoom(preset);
    },
    [requestZoom],
  );

  const resetZoom = useCallback(() => {
    pendingZoomRef.current = null;
    zoomRef.current = 1;
    setZoom(1);
  }, []);

  return {
    zoom,
    zoomBounds: bounds,
    badgeVisible,
    badgeOpacity,
    badgeLabel: formatZoomValue(zoom),
    shouldHandleZoomGesture,
    handleZoomGestureStart,
    handleZoomGestureMove,
    handleZoomGestureEnd,
    selectZoomPreset,
    resetZoom,
  };
}
