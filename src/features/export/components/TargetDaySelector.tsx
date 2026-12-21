import type { TargetDayOffset } from '../exportTypes';

import { StyleSheet, Text, View } from 'react-native';
import ChoiceCard, { ChoiceLabel } from '../../../shared/ui/ChoiceCard';
import { TARGET_DAY_OPTIONS } from '../exportDays';
import { formatDayLabel } from '../../../shared/utils/dayLabel';
import { neo } from '../../../shared/theme/colors';
import { FORM_UDP_GOTHIC_REGULAR } from '../../../shared/theme/fonts';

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
          <ChoiceCard
            key={option.key}
            accessibilityLabel={`対象日 ${option.label}`}
            accessibilityState={{ checked: selected }}
            selected={selected}
            onPress={() => onChange(option.key)}
            style={styles.option}
          >
            <ChoiceLabel>{option.label}</ChoiceLabel>
            <Text style={styles.optionDay}>{formatDayLabel(dayIds[option.key])}</Text>
          </ChoiceCard>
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
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  optionDay: {
    fontSize: 11,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
    fontVariant: ['tabular-nums'],
  },
});
