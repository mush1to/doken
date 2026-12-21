import type { ChoiceOption } from '../exportChoices';

import { StyleSheet, View } from 'react-native';
import ChoiceCard, { ChoiceLabel } from '../../../shared/ui/ChoiceCard';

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
            <ChoiceCard
              key={option.key}
              accessibilityLabel={`${accessibilityName} ${option.label}`}
              accessibilityState={{ checked: selected, disabled: option.disabled }}
              selected={selected}
              disabled={option.disabled}
              onPress={() => onChange(option.key)}
              style={styles.option}
            >
              <ChoiceLabel disabled={option.disabled}>{option.label}</ChoiceLabel>
            </ChoiceCard>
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
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 8,
  },
});
