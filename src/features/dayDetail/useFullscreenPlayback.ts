import { useCallback, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import DokenScreenMode from 'doken-screen-mode';

function runScreenModeChange(change: () => void): void {
  try {
    change();
  } catch {
    return;
  }
}

export function useFullscreenPlayback(available: boolean): {
  fullscreen: boolean;
  enterFullscreen: () => void;
  exitFullscreen: () => void;
} {
  const [requested, setRequested] = useState(false);
  const fullscreen = requested && available;

  const enterFullscreen = useCallback(() => setRequested(true), []);
  const exitFullscreen = useCallback(() => setRequested(false), []);

  useEffect(() => {
    runScreenModeChange(() =>
      fullscreen
        ? DokenScreenMode?.lockLandscapeOrientation()
        : DokenScreenMode?.lockPortraitOrientation(),
    );
  }, [fullscreen]);

  useEffect(() => () => runScreenModeChange(() => DokenScreenMode?.unlockOrientation()), []);

  useEffect(() => {
    if (!fullscreen) {
      return undefined;
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setRequested(false);

      return true;
    });

    return () => subscription.remove();
  }, [fullscreen]);

  return { fullscreen, enterFullscreen, exitFullscreen };
}
