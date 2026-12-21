import type { TextOverlaySettings } from '../../../shared/types/settings';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import X from 'lucide-react-native/icons/x';
import Video, { type OnLoadData, type OnProgressData, type VideoRef } from 'react-native-video';
import TextOverlay from '../../camera/components/TextOverlay';
import { useMeasuredSize } from '../../../shared/hooks/useMeasuredSize';
import IconButton from '../../../shared/ui/IconButton';
import {
  describePlaybackFailure,
  formatClipClock,
  PLAYBACK_FAILURE_NOTICE,
} from '../dayDetailClips';
import {
  getContainedVideoFrame,
  getOverlayFrameScale,
  readFiniteSize,
  type FrameSize,
} from '../playerFrame';
import { clampSeekTime } from '../seekBar';
import { useAutoHideControls } from '../useAutoHideControls';
import { useFullscreenPlayback } from '../useFullscreenPlayback';
import PlayerControls from './PlayerControls';
import type { Recording } from '../../../shared/db/daysRepository';
import { resolveRecordingSource } from '../../../shared/storage/recordingFile';
import { neo } from '../../../shared/theme/colors';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../../../shared/theme/fonts';

type PlaybackState = 'loading' | 'ready' | 'error';

type Props = {
  clip: Recording;
  settings: TextOverlaySettings;
  onClose: () => void;
};

export default function PreviewPlayer({ clip, settings, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [naturalSize, setNaturalSize] = useState<FrameSize | null>(null);
  const { size: layout, handleLayout } = useMeasuredSize();
  const [playbackState, setPlaybackState] = useState<PlaybackState>('loading');
  const [appActive, setAppActive] = useState(() => AppState.currentState === 'active');
  const [retryKey, setRetryKey] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [duration, setDuration] = useState(() => clip.durationMs / 1000);
  const [currentTime, setCurrentTime] = useState(0);
  const retriedRef = useRef(false);
  const videoRef = useRef<VideoRef>(null);
  const source = useMemo(() => resolveRecordingSource(clip.fileName), [clip.fileName]);
  const notice = source.ok
    ? playbackState === 'error'
      ? PLAYBACK_FAILURE_NOTICE
      : null
    : describePlaybackFailure(source.reason);
  const ready = playbackState === 'ready';
  const { fullscreen, enterFullscreen, exitFullscreen } = useFullscreenPlayback(notice === null);
  const { controlsVisible, revealControls, holdControls } = useAutoHideControls(
    ready && !userPaused,
  );

  const handleLoad = useCallback((event: OnLoadData | null | undefined) => {
    retriedRef.current = false;
    setNaturalSize(readFiniteSize(event?.naturalSize));

    const loadedDuration = event?.duration;

    if (
      typeof loadedDuration === 'number' &&
      Number.isFinite(loadedDuration) &&
      loadedDuration > 0
    ) {
      setDuration(loadedDuration);
    }

    setPlaybackState('ready');
  }, []);

  const handleProgress = useCallback((event: OnProgressData) => {
    setCurrentTime(event.currentTime);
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

  const togglePaused = useCallback(() => {
    setUserPaused((current) => !current);
    revealControls();
  }, [revealControls]);

  const handleSeek = useCallback(
    (time: number) => {
      const target = clampSeekTime(time, duration);

      videoRef.current?.seek(target);
      setCurrentTime(target);
      revealControls();
    },
    [duration, revealControls],
  );

  const toggleFullscreen = useCallback(() => {
    if (fullscreen) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }

    revealControls();
  }, [enterFullscreen, exitFullscreen, fullscreen, revealControls]);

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
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View
        style={[
          styles.safeArea,
          {
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        <View style={styles.stage} onLayout={handleLayout}>
          {source.ok && playbackState !== 'error' ? (
            <Video
              key={retryKey}
              ref={videoRef}
              source={{ uri: source.uri }}
              style={styles.fill}
              resizeMode="contain"
              repeat
              paused={!appActive || userPaused}
              muted={clip.isMuted}
              onLoad={handleLoad}
              onProgress={handleProgress}
              onError={handlePlaybackError}
            />
          ) : null}
          {ready ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={userPaused ? '動画を再生' : '動画を一時停止'}
              onPress={togglePaused}
              style={styles.fill}
            />
          ) : null}
          {ready && overlayScale > 0 ? (
            <View pointerEvents="none" style={styles.frameHost}>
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
            <View
              pointerEvents="none"
              style={styles.stateLayer}
              accessibilityLabel="動画の再生失敗"
            >
              <Text style={styles.errorTitle}>{notice.title}</Text>
              <Text style={styles.stateText}>{notice.body}</Text>
            </View>
          )}
          {ready && controlsVisible ? (
            <View pointerEvents="box-none" style={styles.frameHost}>
              <View pointerEvents="box-none" style={{ width: frame.width, height: frame.height }}>
                <PlayerControls
                  paused={userPaused}
                  currentTime={currentTime}
                  duration={duration}
                  fullscreen={fullscreen}
                  onTogglePaused={togglePaused}
                  onSeek={handleSeek}
                  onScrubbingChange={holdControls}
                  onToggleFullscreen={toggleFullscreen}
                />
              </View>
            </View>
          ) : null}
        </View>
      </View>
      {fullscreen ? null : (
        <View pointerEvents="box-none" style={[styles.topBar, { paddingTop: 12 + insets.top }]}>
          <IconButton icon={X} accessibilityLabel="閉じる" color={neo.surface} onPress={onClose} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: neo.ink,
  },
  safeArea: {
    flex: 1,
  },
  stage: {
    flex: 1,
  },
  fill: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  frameHost: {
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
