import { Pressable, StyleSheet, Text, View } from 'react-native';
import { neo } from '../../theme/colors';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../../theme/fonts';

type Props = {
  label: string;
  description?: string;
  value: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  onChange: (value: boolean) => void;
};

export default function ToggleRow({
  label,
  description,
  value,
  disabled = false,
  accessibilityLabel,
  testID,
  onChange,
}: Props) {
  return (
    <Pressable
      testID={testID}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={[styles.row, disabled && styles.rowDisabled]}
    >
      {({ pressed }) => (
        <>
          <View style={styles.textBlock}>
            <Text style={[styles.label, pressed && styles.pressed]}>{label}</Text>
            {description === undefined ? null : (
              <Text style={styles.description}>{description}</Text>
            )}
          </View>
          <View
            style={[
              styles.switch,
              value ? styles.switchOn : styles.switchOff,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.knob} />
          </View>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    paddingVertical: 12,
  },
  rowDisabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.7,
  },
  textBlock: {
    flex: 1,
    gap: 4,
  },
  label: {
    fontSize: 15,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  description: {
    fontSize: 12,
    lineHeight: 18,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  switch: {
    width: 58,
    height: 32,
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 16,
  },
  switchOn: {
    alignItems: 'flex-end',
    backgroundColor: neo.mint,
  },
  switchOff: {
    alignItems: 'flex-start',
    backgroundColor: neo.surfaceMuted,
  },
  knob: {
    width: 22,
    height: 22,
    backgroundColor: neo.surface,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 11,
  },
});
