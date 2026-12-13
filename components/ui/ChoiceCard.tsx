import type { ReactNode } from 'react';
import type { AccessibilityState, StyleProp, ViewStyle } from 'react-native';

import { Pressable, StyleSheet, Text } from 'react-native';
import { neo } from '../../theme/colors';
import { FORM_UDP_GOTHIC_BOLD } from '../../theme/fonts';

type Props = {
  accessibilityLabel: string;
  accessibilityState: AccessibilityState;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

export default function ChoiceCard({
  accessibilityLabel,
  accessibilityState,
  selected,
  disabled = false,
  onPress,
  style,
  children,
}: Props) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="radio"
      accessibilityState={accessibilityState}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        selected && styles.selected,
        disabled && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

export function ChoiceLabel({
  children,
  disabled = false,
}: {
  children: string;
  disabled?: boolean;
}) {
  return <Text style={[styles.label, disabled && styles.labelDisabled]}>{children}</Text>;
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    backgroundColor: neo.surface,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 3,
  },
  selected: {
    backgroundColor: neo.sun,
  },
  disabled: {
    backgroundColor: neo.surfaceMuted,
  },
  pressed: {
    opacity: 0.6,
  },
  label: {
    fontSize: 15,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  labelDisabled: {
    color: neo.inkMuted,
  },
});
