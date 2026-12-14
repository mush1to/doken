import type { LucideIcon } from 'lucide-react-native';

import { Pressable, StyleSheet } from 'react-native';
import { neo } from '../../theme/colors';

interface Props {
  icon: LucideIcon;
  tint: string;
  shape?: 'square' | 'circle';
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
}

export default function HeaderAction({
  icon: Icon,
  tint,
  shape = 'square',
  accessibilityLabel,
  onPress,
  disabled = false,
}: Props) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        shape === 'circle' && styles.circle,
        { backgroundColor: tint },
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Icon size={24} color={neo.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  circle: {
    borderRadius: 23,
  },
  disabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.6,
  },
});
