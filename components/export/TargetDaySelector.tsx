import type { TargetDayOffset } from '../../export/exportTypes';

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { neo } from '../../theme/colors';
import { SHADOW_PRESSED, SHADOW_STICKER } from '../../theme/shadows';
import { TARGET_DAY_OPTIONS } from '../../export/exportDays';
import { formatDayLabel } from '../../utils/dayLabel';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../../theme/fonts';

type Props = {
  value: TargetDayOffset;
  dayIds: Record<TargetDayOffset, string>;
  onChange: (offset: TargetDayOffset) => void;
};

export default function TargetDaySelector({ value, dayIds, onChange }: Props) {
  return (
    <View style={styles.options}>
      {TARGET_DAY_OPTIONS.map((option) => {
        const selected = option.key === value;

        return (
          <Pressable
            key={option.key}
            accessibilityLabel={`対象日 ${option.label}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.key)}
            style={({ pressed }) => [
              styles.option,
              selected && styles.optionSelected,
              pressed && styles.optionPressed,
            ]}
          >
            <Text style={styles.optionLabel}>{option.label}</Text>
            <Text style={styles.optionDay}>{formatDayLabel(dayIds[option.key])}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  options: {
    flexDirection: 'row',
    gap: 10,
  },
  option: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 10,
    paddingHorizontal: 6,
    backgroundColor: neo.surface,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 3,
    boxShadow: SHADOW_STICKER,
  },
  optionSelected: {
    backgroundColor: neo.sun,
  },
  optionPressed: {
    transform: [{ translateX: 2 }, { translateY: 2 }],
    boxShadow: SHADOW_PRESSED,
  },
  optionLabel: {
    fontSize: 15,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  optionDay: {
    fontSize: 11,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
    fontVariant: ['tabular-nums'],
  },
});
