import type { TextOverlayFont } from '../../types/settings';

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TEXT_OVERLAY_FONT_OPTIONS } from '../../settings/settingsRules';
import { neo } from '../../theme/colors';
import { SHADOW_PRESSED, SHADOW_STICKER } from '../../theme/shadows';
import { FORM_UDP_GOTHIC_REGULAR } from '../../theme/fonts';

type Props = {
  label: string;
  value: TextOverlayFont;
  onChange: (font: TextOverlayFont) => void;
};

export default function FontSelector({ label, value, onChange }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.options}>
        {TEXT_OVERLAY_FONT_OPTIONS.map((option) => {
          const selected = option.key === value;

          return (
            <Pressable
              key={option.key}
              accessibilityLabel={`${label}の書体 ${option.label}`}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChange(option.key)}
              style={({ pressed }) => [
                styles.option,
                selected && styles.optionSelected,
                pressed && styles.optionPressed,
              ]}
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
            </Pressable>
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
  label: {
    marginBottom: 10,
    fontSize: 15,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  option: {
    flexBasis: '47%',
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 10,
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
  optionPressed: {
    transform: [{ translateX: 2 }, { translateY: 2 }],
    boxShadow: SHADOW_PRESSED,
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
