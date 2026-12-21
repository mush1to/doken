import type { TextOverlaySettings } from '../../../shared/types/settings';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, StatusBar, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Video, { type OnLoadData, type OnProgressData, type VideoRef } from 'react-native-video';
import TextOverlay from '../../camera/components/TextOverlay';
import { TEXT_OVERLAY_BASE_HEIGHT, TEXT_OVERLAY_BASE_WIDTH } from '../../camera/textOverlayLayout';
import { useMeasuredSize } from '../../../shared/hooks/useMeasuredSize';
import HeaderBar from '../../../shared/ui/HeaderBar';
import { StateBox } from '../../../shared/ui/LoadState';
import MessageCard from '../../../shared/ui/MessageCard';
import {
  describePlaybackFailure,
  formatClipClock,
  PLAYBACK_FAILURE_NOTICE,
  type PlaybackNotice,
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
import { formatDayLabel } from '../../../shared/utils/dayLabel';

type PlaybackState = 'loading' | 'ready' | 'error';

type Props = {
  clip: Recording;
  settings: TextOverlaySettings;
  onClose: () => void;
};

const CARD_BORDER_WIDTH = 3;
const EXPORT_BASE_FRAME: FrameSize = {
  width: TEXT_OVERLAY_BASE_WIDTH,
  height: TEXT_OVERLAY_BASE_HEIGHT,
};

function PlaybackFailure({
  title,
  notice,
  onClose,
}: {
  title: string;
  notice: PlaybackNotice;
  onClose: () => void;
}) {
  return (
    <View style={styles.cardScreen}>
      <StatusBar barStyle="dark-content" />
      <HeaderBar variant="page" title={title} onBack={onClose} />
      <View style={styles.message} accessibilityLabel="動画の再生失敗">
        <MessageCard variant="preview" title={notice.title} body={notice.body} />
      </View>
    </View>
  );
}

export default function PreviewPlayer({ clip, settings, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [naturalSize, setNaturalSize] = useState<FrameSize | null>(null);
  const { size: stageSize, handleLayout: handleStageLayout } = useMeasuredSize();
  const [playbackState, setPlaybackState] = useState<PlaybackState>('loading');
  const [appActive, setAppActive] = useState(() => AppState.currentState === 'active');
  const [retryKey, setRetryKey] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [duration, setDuration] = useState(() => clip.durationMs / 1000);
  const [currentTime, setCurrentTime] = useState(0);
  const retriedRef = useRef(false);
  const videoRef = useRef<VideoRef>(null);
  const source = useMemo(() => resolveRecordingSource(clip.fileName), [clip.fileName]);
  const { fullscreen, enterFullscreen, exitFullscreen } = useFullscreenPlayback(
    source.ok && playbackState !== 'error',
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

  const handleSeek = useCallback(
    (time: number) => {
      const target = clampSeekTime(time, duration);

      videoRef.current?.seek(target);
      setCurrentTime(target);
    },
    [duration],
  );

  const ready = playbackState === 'ready';
  const { controlsVisible, revealControls, holdControls } = useAutoHideControls(
    ready && !userPaused,
  );

  const togglePaused = useCallback(() => {
    setUserPaused((current) => !current);
    revealControls();
  }, [revealControls]);

  const handleControlsSeek = useCallback(
    (time: number) => {
      handleSeek(time);
      revealControls();
    },
    [handleSeek, revealControls],
  );

  const toggleFullscreen = useCallback(() => {
    if (fullscreen) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }

    revealControls();
  }, [enterFullscreen, exitFullscreen, fullscreen, revealControls]);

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

  const title = formatDayLabel(clip.dayId);

  if (!source.ok) {
    return (
      <PlaybackFailure
        title={title}
        notice={describePlaybackFailure(source.reason)}
        onClose={onClose}
      />
    );
  }

  if (playbackState === 'error') {
    return <PlaybackFailure title={title} notice={PLAYBACK_FAILURE_NOTICE} onClose={onClose} />;
  }

  const cardBorder = fullscreen ? 0 : CARD_BORDER_WIDTH;
  const frame = getContainedVideoFrame(
    {
      width: Math.max(0, stageSize.width - cardBorder * 2),
      height: Math.max(0, stageSize.height - cardBorder * 2),
    },
    naturalSize ?? EXPORT_BASE_FRAME,
  );
  const cardWidth = frame.width + cardBorder * 2;
  const overlayScale = getOverlayFrameScale(frame);
  const time = formatClipClock(clip.startedAt);

  return (
    <View
      style={[
        fullscreen ? styles.fullscreenScreen : styles.cardScreen,
        fullscreen
          ? {
              paddingTop: insets.top,
              paddingBottom: insets.bottom,
              paddingLeft: insets.left,
              paddingRight: insets.right,
            }
          : null,
      ]}
    >
      <StatusBar barStyle={fullscreen ? 'light-content' : 'dark-content'} />
      {fullscreen ? null : <HeaderBar variant="page" title={title} onBack={onClose} />}
      <View
        style={[
          styles.body,
          fullscreen
            ? null
            : {
                paddingTop: 20,
                paddingBottom: 24 + insets.bottom,
                paddingLeft: 20 + insets.left,
                paddingRight: 20 + insets.right,
              },
        ]}
      >
        <View style={styles.stage} onLayout={handleStageLayout}>
          <View
            style={[
              fullscreen ? styles.fullscreenFrame : styles.videoCard,
              { width: cardWidth, height: frame.height + cardBorder * 2 },
            ]}
          >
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
            {ready ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={userPaused ? '動画を再生' : '動画を一時停止'}
                onPress={togglePaused}
                style={styles.fill}
              />
            ) : null}
            {ready && overlayScale > 0 ? (
              <TextOverlay time={time} comment={clip.comment} settings={settings} />
            ) : null}
            {playbackState === 'loading' ? (
              <View pointerEvents="none" style={[styles.fill, styles.loading]}>
                <StateBox
                  accessibilityLabel="動画の読込中"
                  loading
                  title="動画を読み込んでいます"
                />
              </View>
            ) : null}
            {ready && controlsVisible ? (
              <PlayerControls
                paused={userPaused}
                currentTime={currentTime}
                duration={duration}
                fullscreen={fullscreen}
                onTogglePaused={togglePaused}
                onSeek={handleControlsSeek}
                onScrubbingChange={holdControls}
                onToggleFullscreen={toggleFullscreen}
              />
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cardScreen: {
    flex: 1,
    backgroundColor: neo.canvas,
  },
  fullscreenScreen: {
    flex: 1,
    backgroundColor: neo.ink,
  },
  message: {
    flex: 1,
  },
  body: {
    flex: 1,
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoCard: {
    backgroundColor: neo.ink,
    borderWidth: CARD_BORDER_WIDTH,
    borderColor: neo.ink,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fullscreenFrame: {
    backgroundColor: neo.ink,
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  loading: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.surface,
  },
});
