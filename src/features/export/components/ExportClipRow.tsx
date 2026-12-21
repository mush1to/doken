import type { SelectionClip } from '../exportTypes';

import { Pressable, StyleSheet, Text, View } from 'react-native';
import Check from 'lucide-react-native/icons/check';
import VolumeX from 'lucide-react-native/icons/volume-x';
import { formatClipClock, formatClipLength } from '../../dayDetail/dayDetailClips';
import { neo } from '../../../shared/theme/colors';
import { FORM_UDP_GOTHIC_BOLD } from '../../../shared/theme/fonts';

const LENGTH_FONT_SIZE = 14;

type Props = {
  clip: SelectionClip;
  index: number;
  total: number;
  selected: boolean;
  onToggle: () => void;
};

export default function ExportClipRow({ clip, index, total, selected, onToggle }: Props) {
  const time = formatClipClock(clip.startedAt);
  const accessibilityLabel = clip.isMuted
    ? `${time} のクリップを選択 ミュート`
    : `${time} のクリップを選択`;

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.row,
        selected && styles.rowSelected,
        pressed && styles.rowPressed,
      ]}
    >
      <View style={[styles.checkbox, selected && styles.checkboxChecked]}>
        {selected ? <Check size={16} color={neo.ink} /> : null}
      </View>
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={styles.timeText}>{formatClipClock(clip.startedAt)}</Text>
          <View style={styles.lengthRow}>
            <Text style={styles.lengthText}>{formatClipLength(clip.durationMs)}</Text>
            {clip.isMuted ? (
              <VolumeX size={LENGTH_FONT_SIZE} color={neo.coral} accessible={false} />
            ) : null}
          </View>
        </View>
      </View>
      <Text style={styles.orderText}>
        {index + 1}/{total}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: neo.surface,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  rowSelected: {
    backgroundColor: neo.surface,
  },
  rowPressed: {
    opacity: 0.6,
  },
  checkbox: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.surfaceMuted,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 3,
  },
  checkboxChecked: {
    backgroundColor: neo.mint,
  },
  body: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 10,
  },
  timeText: {
    fontSize: 20,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
  },
  lengthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  lengthText: {
    fontSize: LENGTH_FONT_SIZE,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
  },
  orderText: {
    fontSize: 12,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
  },
});
