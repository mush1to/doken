import type { SelectionClip } from '../../export/exportTypes';

import { Pressable, StyleSheet, Text, View } from 'react-native';
import Check from 'lucide-react-native/icons/check';
import { formatClipClock, formatClipLength } from '../../dayDetail/dayDetailClips';
import { neo } from '../../theme/colors';
import { SHADOW_PRESSED, SHADOW_STICKER } from '../../theme/shadows';

function formatFormat(clip: SelectionClip): string {
  return clip.format === null
    ? '解像度・fps 不明'
    : `${clip.format.width}×${clip.format.height} / ${clip.format.fps}fps`;
}

type Props = {
  clip: SelectionClip;
  index: number;
  total: number;
  selected: boolean;
  onToggle: () => void;
};

export default function ExportClipRow({ clip, index, total, selected, onToggle }: Props) {
  return (
    <Pressable
      accessibilityLabel={`${formatClipClock(clip.startedAt)} のクリップを選択`}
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
          <Text style={styles.lengthText}>{formatClipLength(clip.durationMs)}</Text>
        </View>
        <Text style={styles.formatText}>{formatFormat(clip)}</Text>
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
    boxShadow: SHADOW_STICKER,
  },
  rowSelected: {
    backgroundColor: neo.surface,
  },
  rowPressed: {
    transform: [{ translateX: 2 }, { translateY: 2 }],
    boxShadow: SHADOW_PRESSED,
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
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 10,
  },
  timeText: {
    fontSize: 20,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
    fontVariant: ['tabular-nums'],
  },
  lengthText: {
    fontSize: 14,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
    fontVariant: ['tabular-nums'],
  },
  formatText: {
    fontSize: 12,
    color: neo.inkMuted,
    fontFamily: 'FORMUDPGothic-Regular',
  },
  orderText: {
    fontSize: 12,
    color: neo.inkMuted,
    fontFamily: 'FORMUDPGothic-Bold',
    fontVariant: ['tabular-nums'],
  },
});
