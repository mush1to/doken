import type { LayoutChangeEvent } from 'react-native';
import type { TextOverlaySettings } from '../../types/settings';

import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { createTextOverlayMetrics } from '../../camera/textOverlayLayout';
import {
  OVERLAY_TEXT_COLOR,
  OVERLAY_TEXT_SHADOW_COLOR,
} from '../../theme/overlay';

type Props = {
  time: string;
  comment: string;
  settings: TextOverlaySettings;
};

export default function TextOverlay({ time, comment, settings }: Props) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;

    setSize((current) =>
      current?.width === width && current?.height === height ? current : { width, height },
    );
  }, []);

  const metrics =
    size === null ? null : createTextOverlayMetrics(settings, size.width, size.height);

  return (
    <View pointerEvents="none" style={styles.overlay} onLayout={handleLayout}>
      {metrics !== null && metrics.scale > 0 ? (
        <View
          style={[
            styles.frame,
            {
              width: metrics.frame.width * metrics.scale,
              height: metrics.frame.height * metrics.scale,
            },
          ]}
        >
          <Text
            allowFontScaling={false}
            style={[
              styles.text,
              {
                fontFamily: metrics.time.fontFamily,
                fontSize: metrics.time.fontSize,
                lineHeight: metrics.time.lineHeight,
                textShadowOffset: { width: 0, height: metrics.shadowOffsetY },
                textShadowRadius: metrics.shadowRadius,
              },
            ]}
          >
            {time}
          </Text>
          {comment.length > 0 ? (
            <Text
              allowFontScaling={false}
              style={[
                styles.text,
                {
                  fontFamily: metrics.comment.fontFamily,
                  fontSize: metrics.comment.fontSize,
                  lineHeight: metrics.comment.lineHeight,
                  marginTop: metrics.comment.marginTop,
                  textShadowOffset: { width: 0, height: metrics.shadowOffsetY },
                  textShadowRadius: metrics.shadowRadius,
                },
              ]}
            >
              {comment}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  text: {
    color: OVERLAY_TEXT_COLOR,
    textAlign: 'center',
    textShadowColor: OVERLAY_TEXT_SHADOW_COLOR,
  },
});
