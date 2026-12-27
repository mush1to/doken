import type { SelectionClip } from '../exportTypes';

import { Pressable, StyleSheet, Text, View } from 'react-native';
import Check from 'lucide-react-native/icons/check';
import Play from 'lucide-react-native/icons/play';
import VolumeX from 'lucide-react-native/icons/volume-x';
import { formatClipClock, formatClipLength } from '../../dayDetail/dayDetailClips';
import IconButton from '../../../shared/ui/IconButton';
import { neo } from '../../../shared/theme/colors';
import { FORM_UDP_GOTHIC_BOLD } from '../../../shared/theme/fonts';
import { FRAME_BORDER_STYLE, PRESSED_STYLE } from '../../../shared/theme/styles';

const LENGTH_FONT_SIZE = 14;

type Props = {
  clip: SelectionClip;
  selected: boolean;
  onToggle: () => void;
  onPlay: () => void;
};

export default function ExportClipRow({ clip, selected, onToggle, onPlay }: Props) {
  const time = formatClipClock(clip.startedAt);
  const accessibilityLabel = clip.isMuted
    ? `${time} のクリップを選択 ミュート`
    : `${time} のクリップを選択`;

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        onPress={onToggle}
        style={({ pressed }) => [styles.selectButton, pressed && PRESSED_STYLE]}
      >
        <View style={[styles.checkbox, selected && styles.checkboxChecked]}>
          {selected ? <Check size={16} color={neo.ink} /> : null}
        </View>
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text style={styles.timeText}>{time}</Text>
            <View style={styles.lengthRow}>
              <Text style={styles.lengthText}>{formatClipLength(clip.durationMs)}</Text>
              {clip.isMuted ? (
                <VolumeX size={LENGTH_FONT_SIZE} color={neo.coral} accessible={false} />
              ) : null}
            </View>
          </View>
        </View>
      </Pressable>
      <IconButton
        icon={Play}
        accessibilityLabel="再生"
        onPress={onPlay}
        size={24}
        style={[styles.actionButton, styles.framedAction]}
      />
    </View>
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
  selectButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
  actionButton: {
    padding: 6,
  },
  framedAction: {
    backgroundColor: neo.surface,
    ...FRAME_BORDER_STYLE,
  },
});
