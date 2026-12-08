import type { CameraDevice } from 'react-native-vision-camera';
import type { GestureResponderEvent } from 'react-native';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated } from 'react-native';
import {
  clampZoom,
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

export function useCameraZoom({ device, canZoom }: Params) {
  const [zoom, setZoom] = useState(1);
  const [badgeVisible, setBadgeVisible] = useState(false);

  const zoomRef = useRef(1);
  const pinchStartDistanceRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef(1);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const badgeOpacity = useRef(new Animated.Value(0)).current;

  const bounds: ZoomBounds = useMemo(() => getZoomBounds(device), [device]);

  const applyZoom = useCallback(
    (value: number) => {
      const nextZoom = clampZoom(value, bounds);
      zoomRef.current = nextZoom;
      setZoom(nextZoom);
    },
    [bounds],
  );

  useEffect(() => {
    applyZoom(zoomRef.current);
  }, [applyZoom]);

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

      applyZoom(
        getPinchZoom(
          pinchStartZoomRef.current,
          pinchStartDistanceRef.current,
          distance,
          bounds,
        ),
      );
      showBadge();
    },
    [applyZoom, bounds, showBadge],
  );

  const handleZoomGestureEnd = useCallback(() => {
    pinchStartDistanceRef.current = null;
    hideBadgeAfterDelay();
  }, [hideBadgeAfterDelay]);

  const selectZoomPreset = useCallback(
    (preset: number) => {
      applyZoom(preset);
    },
    [applyZoom],
  );

  const resetZoom = useCallback(() => {
    applyZoom(1);
  }, [applyZoom]);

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
