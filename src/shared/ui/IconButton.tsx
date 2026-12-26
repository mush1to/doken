import type { StyleProp, ViewStyle } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';

import { Pressable, StyleSheet } from 'react-native';
import { neo } from '../theme/colors';
import { PRESSED_STYLE } from '../theme/styles';

interface Props {
  icon: LucideIcon;
  accessibilityLabel: string;
  onPress: () => void;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export default function IconButton({
  icon: Icon,
  accessibilityLabel,
  onPress,
  size = 28,
  color = neo.ink,
  style,
}: Props) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && PRESSED_STYLE, style]}
    >
      <Icon size={size} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
