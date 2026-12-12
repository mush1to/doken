import type { ChoiceOption } from '../../export/exportChoices';

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { neo } from '../../theme/colors';
import { SHADOW_PRESSED, SHADOW_STICKER } from '../../theme/shadows';
import { FORM_UDP_GOTHIC_BOLD } from '../../theme/fonts';

type Props<T extends string> = {
  accessibilityName: string;
  options: readonly ChoiceOption<T>[];
  value: T;
  onChange: (key: T) => void;
};

export default function ChoiceGroup<T extends string>({
  accessibilityName,
  options,
  value,
  onChange,
}: Props<T>) {
  return (
    <View style={styles.container}>
      <View style={styles.options}>
        {options.map((option) => {
          const selected = option.key === value;

          return (
            <Pressable
              key={option.key}
              accessibilityLabel={`${accessibilityName} ${option.label}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled: option.disabled }}
              disabled={option.disabled}
              onPress={() => onChange(option.key)}
              style={({ pressed }) => [
                styles.option,
                selected && styles.optionSelected,
                option.disabled && styles.optionDisabled,
                pressed && styles.optionPressed,
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  selected && styles.optionTextSelected,
                  option.disabled && styles.optionTextDisabled,
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 12,
  },
  options: {
    flexDirection: 'row',
    gap: 10,
  },
  option: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 8,
    backgroundColor: neo.surface,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 3,
    boxShadow: SHADOW_STICKER,
  },
  optionSelected: {
    backgroundColor: neo.sun,
  },
  optionDisabled: {
    backgroundColor: neo.surfaceMuted,
  },
  optionPressed: {
    transform: [{ translateX: 2 }, { translateY: 2 }],
    boxShadow: SHADOW_PRESSED,
  },
  optionText: {
    fontSize: 15,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  optionTextSelected: {
    color: neo.ink,
  },
  optionTextDisabled: {
    color: neo.inkMuted,
  },
});
