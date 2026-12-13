import type { LayoutChangeEvent } from 'react-native';
import type { OnLoadData } from 'react-native-video';
import type { TextOverlaySettings } from '../../types/settings';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import X from 'lucide-react-native/icons/x';
import Video from 'react-native-video';
import TextOverlay from '../camera/TextOverlay';
import IconButton from '../ui/IconButton';
import {
  describePlaybackFailure,
  formatClipClock,
  PLAYBACK_FAILURE_NOTICE,
} from '../../dayDetail/dayDetailClips';
import {
  getContainedVideoFrame,
  getOverlayFrameScale,
  readFiniteSize,
  type FrameSize,
} from '../../dayDetail/playerFrame';
import type { Recording } from '../../db/daysRepository';
import { resolveRecordingSource } from '../../storage/recordingFile';
import { neo } from '../../theme/colors';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../../theme/fonts';

type PlaybackState = 'loading' | 'ready' | 'error';

type Props = {
  clip: Recording;
  settings: TextOverlaySettings;
  onClose: () => void;
};

export default function PreviewPlayer({ clip, settings, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [layout, setLayout] = useState<FrameSize>({ width: 0, height: 0 });
  const [naturalSize, setNaturalSize] = useState<FrameSize | null>(null);
  const [playbackState, setPlaybackState] = useState<PlaybackState>('loading');
  const [appActive, setAppActive] = useState(() => AppState.currentState === 'active');
  const [retryKey, setRetryKey] = useState(0);
  const retriedRef = useRef(false);
  const source = useMemo(() => resolveRecordingSource(clip.fileName), [clip.fileName]);
  const notice = source.ok
    ? playbackState === 'error'
      ? PLAYBACK_FAILURE_NOTICE
      : null
    : describePlaybackFailure(source.reason);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;

    setLayout((current) =>
      current.width === width && current.height === height ? current : { width, height },
    );
  }, []);

  const handleLoad = useCallback((event: OnLoadData | null | undefined) => {
    retriedRef.current = false;
    setNaturalSize(readFiniteSize(event?.naturalSize));
    setPlaybackState('ready');
  }, []);

  const handlePlaybackError = useCallback(() => {
    if (!retriedRef.current) {
      retriedRef.current = true;
      setPlaybackState('loading');
      setRetryKey((current) => current + 1);

      return;
    }

    setPlaybackState('error');
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setAppActive(state === 'active');
    });

    setAppActive(AppState.currentState === 'active');

    return () => subscription.remove();
  }, []);

  const frame = getContainedVideoFrame(layout, naturalSize);
  const overlayScale = getOverlayFrameScale(frame);
  const time = formatClipClock(clip.startedAt);

  return (
    <View style={styles.container} onLayout={handleLayout}>
      <StatusBar barStyle="light-content" />
      {source.ok && playbackState !== 'error' ? (
        <Video
          key={retryKey}
          source={{ uri: source.uri }}
          style={styles.video}
          resizeMode="contain"
          repeat
          paused={!appActive}
          muted={clip.isMuted}
          onLoad={handleLoad}
          onError={handlePlaybackError}
        />
      ) : null}
      {playbackState === 'ready' && overlayScale > 0 ? (
        <View pointerEvents="none" style={styles.overlayHost}>
          <View style={[styles.overlayFrame, { width: frame.width, height: frame.height }]}>
            <TextOverlay time={time} comment={clip.comment} settings={settings} />
          </View>
        </View>
      ) : null}
      {source.ok && playbackState === 'loading' ? (
        <View pointerEvents="none" style={styles.stateLayer} accessibilityLabel="動画の読込中">
          <ActivityIndicator size="small" color={neo.surface} />
          <Text style={styles.stateText}>動画を読み込んでいます</Text>
        </View>
      ) : null}
      {notice === null ? null : (
        <View pointerEvents="none" style={styles.stateLayer} accessibilityLabel="動画の再生失敗">
          <Text style={styles.errorTitle}>{notice.title}</Text>
          <Text style={styles.stateText}>{notice.body}</Text>
        </View>
      )}
      <View pointerEvents="box-none" style={[styles.topBar, { paddingTop: 12 + insets.top }]}>
        <IconButton icon={X} accessibilityLabel="閉じる" color={neo.surface} onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: neo.ink,
  },
  video: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  overlayHost: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayFrame: {
    overflow: 'hidden',
  },
  stateLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 32,
    backgroundColor: neo.ink,
  },
  stateText: {
    fontSize: 14,
    lineHeight: 22,
    color: neo.surfaceMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
    textAlign: 'center',
  },
  errorTitle: {
    fontSize: 18,
    color: neo.surface,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    textAlign: 'center',
  },
  topBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
});
