import type { LucideIcon } from 'lucide-react-native';

import { Pressable, StyleSheet } from 'react-native';
import { neo } from '../../theme/colors';
import { SHADOW_ICON } from '../../theme/shadows';

interface Props {
  icon: LucideIcon;
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
}

export default function HeaderAction({
  icon: Icon,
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
    backgroundColor: neo.surface,
    boxShadow: SHADOW_ICON,
  },
  disabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.6,
  },
});
