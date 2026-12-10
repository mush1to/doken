import { Animated, StyleSheet, Text } from 'react-native';
import { neo } from '../../theme/colors';
import { SHADOW_STICKER } from '../../theme/shadows';
import { FORM_UDP_GOTHIC_BOLD } from '../../theme/fonts';

type Props = {
  label: string;
  top: number;
  opacity: Animated.Value;
};

export default function ZoomBadge({ label, top, opacity }: Props) {
  return (
    <Animated.View pointerEvents="none" style={[styles.badge, { top, opacity }]}>
      <Text style={styles.label}>{label}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    left: '50%',
    width: 76,
    marginLeft: -38,
    alignItems: 'center',
    paddingVertical: 8,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_STICKER,
  },
  label: {
    fontSize: 16,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
  },
});
