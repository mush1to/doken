import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

const CONTROLS_HIDE_DELAY_MS = 3000;

export function useAutoHideControls(playing: boolean): {
  controlsVisible: boolean;
  revealControls: () => void;
  holdControls: (holding: boolean) => void;
} {
  const [controlsVisible, setControlsVisible] = useState(true);
  const [holding, setHolding] = useState(false);
  const [interaction, setInteraction] = useState(0);
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(false);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    setInteraction((current) => current + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const applyScreenReader = (enabled: boolean) => {
      if (!active) {
        return;
      }

      setScreenReaderEnabled(enabled);
      revealControls();
    };
    const subscription = AccessibilityInfo.addEventListener(
      'screenReaderChanged',
      applyScreenReader,
    );

    void AccessibilityInfo.isScreenReaderEnabled().then(applyScreenReader, () => undefined);

    return () => {
      active = false;
      subscription.remove();
    };
  }, [revealControls]);

  useEffect(() => {
    if (!controlsVisible || !playing || holding || screenReaderEnabled) {
      return undefined;
    }

    const timer = setTimeout(() => setControlsVisible(false), CONTROLS_HIDE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [controlsVisible, playing, holding, screenReaderEnabled, interaction]);

  return {
    controlsVisible: controlsVisible || screenReaderEnabled,
    revealControls,
    holdControls: setHolding,
  };
}
