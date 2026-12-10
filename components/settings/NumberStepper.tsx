import { Pressable, StyleSheet, Text, View } from 'react-native';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import { neo } from '../../theme/colors';
import { SHADOW_PRESSED, SHADOW_STICKER } from '../../theme/shadows';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../../theme/fonts';

type Props = {
  label: string;
  accessibilityName?: string;
  value: string;
  canDecrease: boolean;
  canIncrease: boolean;
  disabled?: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
};

export default function NumberStepper({
  label,
  accessibilityName,
  value,
  canDecrease,
  canIncrease,
  disabled = false,
  onDecrease,
  onIncrease,
}: Props) {
  const name = accessibilityName ?? label;

  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.controls}>
        <Pressable
          accessibilityLabel={`${name}を減らす`}
          accessibilityRole="button"
          accessibilityState={{ disabled: disabled || !canDecrease }}
          disabled={disabled || !canDecrease}
          onPress={onDecrease}
          style={({ pressed }) => [
            styles.stepButton,
            (disabled || !canDecrease) && styles.stepButtonDisabled,
            pressed && styles.stepButtonPressed,
          ]}
        >
          <Minus size={18} color={neo.ink} />
        </Pressable>
        <Text accessibilityLabel={`${name} ${value}`} style={styles.value}>
          {value}
        </Text>
        <Pressable
          accessibilityLabel={`${name}を増やす`}
          accessibilityRole="button"
          accessibilityState={{ disabled: disabled || !canIncrease }}
          disabled={disabled || !canIncrease}
          onPress={onIncrease}
          style={({ pressed }) => [
            styles.stepButton,
            (disabled || !canIncrease) && styles.stepButtonDisabled,
            pressed && styles.stepButtonPressed,
          ]}
        >
          <Plus size={18} color={neo.ink} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
  },
  label: {
    flexShrink: 1,
    fontSize: 15,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.surface,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 3,
    boxShadow: SHADOW_STICKER,
  },
  stepButtonPressed: {
    transform: [{ translateX: 2 }, { translateY: 2 }],
    boxShadow: SHADOW_PRESSED,
  },
  stepButtonDisabled: {
    opacity: 0.4,
  },
  value: {
    minWidth: 44,
    fontSize: 17,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
});
