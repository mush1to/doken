import type { ReactNode } from 'react';
import type { FrameSize } from '../playerFrame';

import { StyleSheet, View } from 'react-native';
import { getOverlayFrameScale } from '../playerFrame';

type Props = {
  ready: boolean;
  frame: FrameSize;
  children: ReactNode;
};

export default function PlaybackOverlay({ ready, frame, children }: Props) {
  if (!ready || getOverlayFrameScale(frame) <= 0) {
    return null;
  }

  return (
    <View pointerEvents="none" style={styles.host}>
      <View style={[styles.frame, { width: frame.width, height: frame.height }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    overflow: 'hidden',
  },
});
