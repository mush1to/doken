import type { TextOverlayFont } from '../../../shared/types/settings';

import { StyleSheet, Text, View } from 'react-native';
import ChoiceCard from '../../../shared/ui/ChoiceCard';
import { TEXT_OVERLAY_FONT_OPTIONS } from '../../../shared/settingsRules';
import { neo } from '../../../shared/theme/colors';
import { FORM_UDP_GOTHIC_REGULAR } from '../../../shared/theme/fonts';

type Props = {
  accessibilityName: string;
  value: TextOverlayFont;
  onChange: (font: TextOverlayFont) => void;
};

export default function FontSelector({ accessibilityName, value, onChange }: Props) {
  return (
    <View style={styles.container}>
      <View style={styles.options}>
        {TEXT_OVERLAY_FONT_OPTIONS.map((option) => {
          const selected = option.key === value;

          return (
            <ChoiceCard
              key={option.key}
              accessibilityLabel={`${accessibilityName}の書体 ${option.label}`}
              accessibilityState={{ selected }}
              selected={selected}
              onPress={() => onChange(option.key)}
              style={styles.option}
            >
              <Text
                style={[
                  styles.optionText,
                  { fontFamily: option.key },
                  selected && styles.optionTextSelected,
                ]}
              >
                あA
              </Text>
              <Text style={[styles.optionLabel, selected && styles.optionTextSelected]}>
                {option.label}
              </Text>
            </ChoiceCard>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 10,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  option: {
    flexBasis: '47%',
    flexGrow: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  optionText: {
    fontSize: 20,
    lineHeight: 26,
    color: neo.ink,
  },
  optionLabel: {
    marginTop: 4,
    fontSize: 11,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
    textAlign: 'center',
  },
  optionTextSelected: {
    color: neo.ink,
  },
});
