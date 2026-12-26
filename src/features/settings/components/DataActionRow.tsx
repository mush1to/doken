import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { neo } from '../../../shared/theme/colors';
import { CAPTION_TEXT_STYLE, LABEL_TEXT_STYLE } from '../../../shared/theme/styles';

type Props = {
  label: string;
  description: string;
  disabled?: boolean;
  onPress: () => void;
};

export default function DataActionRow({ label, description, disabled = false, onPress }: Props) {
  return (
    <Pressable
      accessibilityLabel={`${label} ${description}`}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        disabled && styles.rowDisabled,
        pressed && styles.rowPressed,
      ]}
    >
      <View style={styles.textBlock}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.description}>{description}</Text>
      </View>
      <ChevronRight size={20} color={neo.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  rowDisabled: {
    opacity: 0.5,
  },
  rowPressed: {
    opacity: 0.7,
  },
  textBlock: {
    flex: 1,
    gap: 4,
  },
  label: {
    ...LABEL_TEXT_STYLE,
  },
  description: {
    ...CAPTION_TEXT_STYLE,
  },
});
