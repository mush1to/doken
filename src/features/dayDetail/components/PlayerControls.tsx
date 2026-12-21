import type { AccessibilityActionEvent } from 'react-native';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import Maximize from 'lucide-react-native/icons/maximize';
import Minimize from 'lucide-react-native/icons/minimize';
import Pause from 'lucide-react-native/icons/pause';
import Play from 'lucide-react-native/icons/play';
import { useMeasuredSize } from '../../../shared/hooks/useMeasuredSize';
import IconButton from '../../../shared/ui/IconButton';
import { neo } from '../../../shared/theme/colors';
import { FORM_UDP_GOTHIC_BOLD } from '../../../shared/theme/fonts';
import { PLAYER_CONTROL_BAR_COLOR, PLAYER_SEEK_TRACK_COLOR } from '../../../shared/theme/overlay';
import { formatDurationClock } from '../../../shared/utils/format';
import { formatClipLength } from '../dayDetailClips';
import { clampSeekTime, getSeekRatio, getSeekTimeAt } from '../seekBar';

const THUMB_SIZE = 14;
const SEEK_BAR_HEIGHT = 36;
const SEEK_TRACK_HEIGHT = 4;
const ACCESSIBILITY_SEEK_STEP_RATIO = 0.1;
const ACCESSIBILITY_SEEK_MIN_STEP = 1;
const SEEK_ACCESSIBILITY_ACTIONS = [{ name: 'increment' }, { name: 'decrement' }];

function formatPlaybackTime(seconds: number): string {
  return formatDurationClock(seconds * 1000, '0:00', 'floor', false);
}

type SeekBarProps = {
  currentTime: number;
  duration: number;
  timeText: string;
  onScrub: (time: number | null) => void;
  onSeek: (time: number) => void;
};

function SeekBar({ currentTime, duration, timeText, onScrub, onSeek }: SeekBarProps) {
  const { size, handleLayout } = useMeasuredSize();
  const latestRef = useRef({ width: size.width, duration, onScrub, onSeek });
  const startXRef = useRef(0);

  latestRef.current = { width: size.width, duration, onScrub, onSeek };

  const panResponder = useMemo(() => {
    const timeAt = (position: number) =>
      getSeekTimeAt(position, latestRef.current.width, latestRef.current.duration);
    const commit = (position: number) => {
      const time = timeAt(position);

      latestRef.current.onScrub(null);
      latestRef.current.onSeek(time);
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        startXRef.current = event.nativeEvent.locationX;
        latestRef.current.onScrub(timeAt(startXRef.current));
      },
      onPanResponderMove: (_event, gesture) => {
        latestRef.current.onScrub(timeAt(startXRef.current + gesture.dx));
      },
      onPanResponderRelease: (_event, gesture) => commit(startXRef.current + gesture.dx),
      onPanResponderTerminate: (_event, gesture) => commit(startXRef.current + gesture.dx),
    });
  }, []);

  const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
    const step = Math.max(ACCESSIBILITY_SEEK_MIN_STEP, duration * ACCESSIBILITY_SEEK_STEP_RATIO);
    const direction = event.nativeEvent.actionName === 'increment' ? 1 : -1;

    onSeek(clampSeekTime(currentTime + step * direction, duration));
  };

  const ratio = getSeekRatio(currentTime, duration);

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="再生位置"
      accessibilityValue={{ text: timeText }}
      accessibilityActions={SEEK_ACCESSIBILITY_ACTIONS}
      onAccessibilityAction={handleAccessibilityAction}
      style={styles.seekBar}
      onLayout={handleLayout}
      {...panResponder.panHandlers}
    >
      <View pointerEvents="none" style={styles.track}>
        <View style={[styles.trackPlayed, { width: ratio * size.width }]} />
      </View>
      <View
        pointerEvents="none"
        style={[styles.thumb, { left: ratio * size.width - THUMB_SIZE / 2 }]}
      />
    </View>
  );
}

type Props = {
  paused: boolean;
  currentTime: number;
  duration: number;
  fullscreen: boolean;
  onTogglePaused: () => void;
  onSeek: (time: number) => void;
  onScrubbingChange: (scrubbing: boolean) => void;
  onToggleFullscreen: () => void;
};

export default function PlayerControls({
  paused,
  currentTime,
  duration,
  fullscreen,
  onTogglePaused,
  onSeek,
  onScrubbingChange,
  onToggleFullscreen,
}: Props) {
  const [scrubTime, setScrubTime] = useState<number | null>(null);

  const handleScrub = useCallback(
    (time: number | null) => {
      setScrubTime(time);
      onScrubbingChange(time !== null);
    },
    [onScrubbingChange],
  );

  useEffect(() => () => onScrubbingChange(false), [onScrubbingChange]);

  const shownTime = scrubTime ?? currentTime;
  const timeText = `${formatPlaybackTime(shownTime)} / ${formatClipLength(duration * 1000)}`;

  return (
    <View style={styles.bar}>
      <IconButton
        icon={paused ? Play : Pause}
        accessibilityLabel={paused ? '再生' : '一時停止'}
        onPress={onTogglePaused}
        size={22}
        color={neo.surface}
        style={styles.iconButton}
      />
      <Text allowFontScaling={false} numberOfLines={1} style={styles.time}>
        {timeText}
      </Text>
      <SeekBar
        currentTime={shownTime}
        duration={duration}
        timeText={timeText}
        onScrub={handleScrub}
        onSeek={onSeek}
      />
      <IconButton
        icon={fullscreen ? Minimize : Maximize}
        accessibilityLabel={fullscreen ? '全画面表示を終了' : '全画面表示'}
        onPress={onToggleFullscreen}
        size={22}
        color={neo.surface}
        style={styles.iconButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    backgroundColor: PLAYER_CONTROL_BAR_COLOR,
  },
  iconButton: {
    width: 40,
    height: 40,
  },
  time: {
    fontSize: 12,
    color: neo.surface,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
  },
  seekBar: {
    flex: 1,
    height: SEEK_BAR_HEIGHT,
    justifyContent: 'center',
    marginHorizontal: THUMB_SIZE / 2,
  },
  track: {
    height: SEEK_TRACK_HEIGHT,
    borderRadius: SEEK_TRACK_HEIGHT / 2,
    backgroundColor: PLAYER_SEEK_TRACK_COLOR,
    overflow: 'hidden',
  },
  trackPlayed: {
    height: SEEK_TRACK_HEIGHT,
    backgroundColor: neo.surface,
  },
  thumb: {
    position: 'absolute',
    top: (SEEK_BAR_HEIGHT - THUMB_SIZE) / 2,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: neo.surface,
  },
});
