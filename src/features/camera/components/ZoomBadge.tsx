import { Animated, StyleSheet, Text } from 'react-native';
import { neo } from '../../../shared/theme/colors';
import { FORM_UDP_GOTHIC_BOLD } from '../../../shared/theme/fonts';
import { FRAME_BORDER_STYLE } from '../../../shared/theme/styles';

type Props = {
  label: string;
  left: number;
  bottom: number;
  opacity: Animated.Value;
};

export default function ZoomBadge({ label, left, bottom, opacity }: Props) {
  return (
    <Animated.View pointerEvents="none" style={[styles.badge, { left, bottom, opacity }]}>
      <Text style={styles.label}>{label}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    width: 76,
    alignItems: 'center',
    paddingVertical: 8,
    backgroundColor: neo.surface,
    ...FRAME_BORDER_STYLE,
  },
  label: {
    fontSize: 16,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
  },
});
