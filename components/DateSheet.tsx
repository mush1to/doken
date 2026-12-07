import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import X from 'lucide-react-native/icons/x';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { neo } from '../theme/colors';
import { OVERLAY_COLOR } from '../theme/overlay';
import { SHADOW_PRESSED, SHADOW_STICKER } from '../theme/shadows';
import IconButton from './ui/IconButton';

export interface DateOption {
  id: string;
  label: string;
}

interface Props {
  visible: boolean;
  dates: DateOption[];
  onSelect: (dayId: string) => void;
  onClose: () => void;
}

export default function DateSheet({ visible, dates, onSelect, onClose }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable accessible={false} style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]}
          onPress={(event) => event.stopPropagation()}
        >
          <View style={styles.header}>
            <View style={styles.side} />
            <Text style={styles.title}>日付を選ぶ</Text>
            <View style={[styles.side, styles.sideRight]}>
              <IconButton
                icon={X}
                size={24}
                accessibilityLabel="閉じる"
                onPress={onClose}
              />
            </View>
          </View>
          <View style={styles.list}>
            {dates.map((date) => (
              <Pressable
                key={date.id}
                accessibilityLabel={date.label}
                accessibilityRole="button"
                onPress={() => onSelect(date.id)}
                style={({ pressed }) => [
                  styles.row,
                  pressed && styles.rowPressed,
                ]}
              >
                <Text style={styles.rowText}>{date.label}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: OVERLAY_COLOR,
  },
  sheet: {
    paddingTop: 16,
    paddingHorizontal: 20,
    backgroundColor: neo.canvas,
    borderTopWidth: 3,
    borderTopColor: neo.ink,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  side: {
    width: 40,
    alignItems: 'flex-start',
  },
  sideRight: {
    alignItems: 'flex-end',
  },
  title: {
    flex: 1,
    fontSize: 18,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
    textAlign: 'center',
  },
  list: {
    gap: 10,
    marginTop: 16,
  },
  row: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: neo.surface,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_STICKER,
  },
  rowPressed: {
    transform: [{ translateX: 2 }, { translateY: 2 }],
    boxShadow: SHADOW_PRESSED,
  },
  rowText: {
    fontSize: 16,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
  },
});
