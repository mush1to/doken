import { Animated, StyleSheet, Text } from 'react-native';
import { neo } from '../../../shared/theme/colors';
import { FORM_UDP_GOTHIC_BOLD } from '../../../shared/theme/fonts';

type Props = {
  label: string;
  bottom: number;
  opacity: Animated.Value;
};

export default function ZoomBadge({ label, bottom, opacity }: Props) {
  return (
    <Animated.View pointerEvents="none" style={[styles.badge, { bottom, opacity }]}>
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
  },
  label: {
    fontSize: 16,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
  },
});
