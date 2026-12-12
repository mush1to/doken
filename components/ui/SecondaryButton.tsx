import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';

import { Pressable, StyleSheet, Text } from 'react-native';
import { neo } from '../../theme/colors';
import { SHADOW_BUTTON, SHADOW_PRESSED } from '../../theme/shadows';
import { FORM_UDP_GOTHIC_REGULAR } from '../../theme/fonts';

interface Props {
  label: string;
  onPress: () => void;
  icon?: LucideIcon;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export default function SecondaryButton({
  label,
  onPress,
  icon: Icon,
  disabled = false,
  style,
  textStyle,
}: Props) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        disabled && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {Icon ? <Icon size={18} color={neo.ink} /> : null}
      <Text style={[styles.text, textStyle]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_BUTTON,
  },
  disabled: {
    opacity: 0.6,
  },
  pressed: {
    transform: [{ translateX: 4 }, { translateY: 4 }],
    boxShadow: SHADOW_PRESSED,
  },
  text: {
    fontSize: 16,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
});
