import type { OnLoadData } from 'react-native-video';
import type { TextOverlaySettings } from '../../../shared/types/settings';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StatusBar, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Maximize from 'lucide-react-native/icons/maximize';
import Minimize from 'lucide-react-native/icons/minimize';
import Video from 'react-native-video';
import TextOverlay from '../../camera/components/TextOverlay';
import { TEXT_OVERLAY_BASE_HEIGHT, TEXT_OVERLAY_BASE_WIDTH } from '../../camera/textOverlayLayout';
import { useMeasuredSize } from '../../../shared/hooks/useMeasuredSize';
import HeaderBar from '../../../shared/ui/HeaderBar';
import IconButton from '../../../shared/ui/IconButton';
import { StateBox } from '../../../shared/ui/LoadState';
import MessageCard from '../../../shared/ui/MessageCard';
import PrimaryButton from '../../../shared/ui/PrimaryButton';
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
import { useFullscreenPlayback } from '../useFullscreenPlayback';
import type { Recording } from '../../../shared/db/daysRepository';
import { resolveRecordingSource } from '../../../shared/storage/recordingFile';
import { neo } from '../../../shared/theme/colors';
import { SHADOW_CARD, SHADOW_ICON } from '../../../shared/theme/shadows';
import { formatDayLabel } from '../../../shared/utils/dayLabel';

type PlaybackState = 'loading' | 'ready' | 'error';

type Props = {
  clip: Recording;
  settings: TextOverlaySettings;
  onClose: () => void;
};

const CARD_BORDER_WIDTH = 3;
const CARD_BUTTON_GAP = 20;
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
  const { size: buttonSize, handleLayout: handleButtonLayout } = useMeasuredSize();
  const [playbackState, setPlaybackState] = useState<PlaybackState>('loading');
  const [appActive, setAppActive] = useState(() => AppState.currentState === 'active');
  const [retryKey, setRetryKey] = useState(0);
  const retriedRef = useRef(false);
  const source = useMemo(() => resolveRecordingSource(clip.fileName), [clip.fileName]);
  const { fullscreen, enterFullscreen, exitFullscreen } = useFullscreenPlayback(
    source.ok && playbackState !== 'error',
  );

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
  const reservedHeight = fullscreen ? 0 : buttonSize.height + CARD_BUTTON_GAP;
  const frame = getContainedVideoFrame(
    {
      width: Math.max(0, stageSize.width - cardBorder * 2),
      height: Math.max(0, stageSize.height - reservedHeight - cardBorder * 2),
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
        <View
          style={[styles.stage, fullscreen ? styles.stageFullscreen : null]}
          onLayout={handleStageLayout}
        >
          <View
            style={[
              fullscreen ? styles.fullscreenFrame : styles.videoCard,
              { width: cardWidth, height: frame.height + cardBorder * 2 },
            ]}
          >
            <Video
              key={retryKey}
              source={{ uri: source.uri }}
              style={styles.fill}
              resizeMode="contain"
              repeat
              paused={!appActive}
              muted={clip.isMuted}
              onLoad={handleLoad}
              onError={handlePlaybackError}
            />
            {playbackState === 'ready' && overlayScale > 0 ? (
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
          </View>
          {fullscreen ? null : (
            <View
              style={[styles.fullscreenAction, { width: cardWidth }]}
              onLayout={handleButtonLayout}
            >
              <PrimaryButton label="全画面表示" icon={Maximize} onPress={enterFullscreen} />
            </View>
          )}
        </View>
        {fullscreen ? (
          <IconButton
            icon={Minimize}
            accessibilityLabel="全画面表示を終了"
            onPress={exitFullscreen}
            size={24}
            style={styles.exitButton}
          />
        ) : null}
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
  },
  stageFullscreen: {
    justifyContent: 'center',
  },
  videoCard: {
    backgroundColor: neo.ink,
    borderWidth: CARD_BORDER_WIDTH,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_CARD,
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
  fullscreenAction: {
    marginTop: CARD_BUTTON_GAP,
  },
  exitButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 46,
    height: 46,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_ICON,
  },
});
