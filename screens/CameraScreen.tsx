import type { ReactNode } from 'react';
import type { CameraSessionConfig } from 'react-native-vision-camera';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MessageSquare from 'lucide-react-native/icons/message-square';
import SwitchCamera from 'lucide-react-native/icons/switch-camera';
import X from 'lucide-react-native/icons/x';
import { Camera, useCameraDevice, useVideoOutput } from 'react-native-vision-camera';
import {
  createPreviewParams,
  createRecordingFormatPlan,
  formatRecordingTimer,
  RECORDING_MAX_DURATION_LABEL,
} from '../camera/recordingFormat';
import { ZOOM_PRESETS } from '../camera/zoom';
import CommentModal from '../components/CommentModal';
import TextOverlay from '../components/camera/TextOverlay';
import ZoomBadge from '../components/camera/ZoomBadge';
import HeaderBar from '../components/ui/HeaderBar';
import PrimaryButton from '../components/ui/PrimaryButton';
import { useCameraScreenMode } from '../hooks/useCameraScreenMode';
import { useCameraZoom } from '../hooks/useCameraZoom';
import { useCapturePermissions } from '../hooks/useCapturePermissions';
import { useVideoRecorder, type VideoRecording } from '../hooks/useVideoRecorder';
import { getTextOverlaySettings } from '../storage/settings';
import { neo } from '../theme/colors';
import { SHADOW_BUTTON, SHADOW_CARD, SHADOW_PRESSED, SHADOW_STICKER } from '../theme/shadows';
import type { ScreenProps } from '../types/navigation';
import type { TextOverlaySettings } from '../types/settings';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../theme/fonts';
import { formatHourMinute } from '../utils/format';
import {
  CAPTURE_BLOCKED_BODY,
  CAPTURE_BLOCKED_TITLE,
  CAPTURE_PERMISSION_CAMERA_BODY,
  CAPTURE_PERMISSION_TITLE,
  CAPTURE_UNAVAILABLE_BODY,
  CAPTURE_UNAVAILABLE_TITLE,
} from '../permissions/guidance';

const CAMERA_POSITIONS = ['back', 'front'] as const;

const formatClock = formatHourMinute;

const SquareButton = ({
  accessibilityLabel,
  onPress,
  disabled = false,
  active = false,
  children,
}: {
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
  children: ReactNode;
}) => (
  <Pressable
    accessibilityLabel={accessibilityLabel}
    accessibilityRole="button"
    accessibilityState={{ disabled, selected: active }}
    disabled={disabled}
    onPress={onPress}
    style={({ pressed }) => [
      styles.squareButton,
      active && styles.squareButtonActive,
      disabled && styles.squareButtonDisabled,
      pressed && styles.squareButtonPressed,
    ]}
  >
    {children}
  </Pressable>
);

const CaptureMessage = ({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children?: ReactNode;
}) => (
  <View style={styles.messageContainer}>
    <View style={styles.messageCard}>
      <Text style={styles.messageTitle}>{title}</Text>
      <Text style={styles.messageBody}>{body}</Text>
      {children ? <View style={styles.messageActions}>{children}</View> : null}
    </View>
  </View>
);

export default function CameraScreen({ navigation }: ScreenProps<'Camera'>) {
  useCameraScreenMode();

  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const { permissions, requesting, request } = useCapturePermissions();
  const [position, setPosition] = useState<(typeof CAMERA_POSITIONS)[number]>('back');
  const [comment, setComment] = useState('');
  const [commentModalVisible, setCommentModalVisible] = useState(false);
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const [appIsActive, setAppIsActive] = useState(() => AppState.currentState === 'active');
  const [isSessionReady, setIsSessionReady] = useState(false);
  const [deviceWaitExpired, setDeviceWaitExpired] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const textOverlaySettings = getTextOverlaySettings();

  const commentRef = useRef(comment);
  const sessionFpsRef = useRef<number | undefined>(undefined);
  const recordingClockRef = useRef(clock);
  const recordingTextOverlaySettingsRef = useRef<TextOverlaySettings | null>(null);

  const device = useCameraDevice(position);
  const formatPlan = useMemo(
    () => createRecordingFormatPlan((fps) => device !== undefined && device.supportsFPS(fps)),
    [device],
  );
  const videoOutput = useVideoOutput({
    targetResolution: formatPlan.targetResolution,
    enableAudio: true,
  });
  const cameraOutputs = useMemo(() => [videoOutput], [videoOutput]);

  const cameraPermission = permissions?.camera;
  const microphonePermission = permissions?.microphone;
  const permissionsGranted =
    cameraPermission === 'granted' && microphonePermission === 'granted';
  const permissionsBlocked =
    cameraPermission === 'blocked' || microphonePermission === 'blocked';
  const permissionsUnavailable =
    cameraPermission === 'unavailable' || microphonePermission === 'unavailable';
  const cameraActive = isFocused && appIsActive && permissionsGranted;
  const canRecord = cameraActive && isSessionReady;
  const canZoom = isSessionReady;

  const {
    zoom,
    zoomBounds,
    badgeVisible,
    badgeOpacity,
    badgeLabel,
    shouldHandleZoomGesture,
    handleZoomGestureStart,
    handleZoomGestureMove,
    handleZoomGestureEnd,
    selectZoomPreset,
    resetZoom,
  } = useCameraZoom({ device, canZoom });

  const handleCommentSubmit = useCallback((value: string) => {
    commentRef.current = value;
    setComment(value);
    setCommentModalVisible(false);
  }, []);

  const handleCommentCancel = useCallback(() => {
    setCommentModalVisible(false);
  }, []);

  const handleOpenComment = useCallback(() => {
    setCommentModalVisible(true);
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setAppIsActive(state === 'active');
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (device !== undefined) {
      setDeviceWaitExpired(false);

      return;
    }

    const timer = setTimeout(() => {
      setDeviceWaitExpired(true);
    }, 2000);

    return () => clearTimeout(timer);
  }, [device, position]);

  const handleSessionConfigSelected = useCallback((config: CameraSessionConfig) => {
    sessionFpsRef.current = config.selectedFPS;
  }, []);

  const handleRecordingFinished = useCallback(
    (recording: VideoRecording) => {
      setCommentModalVisible(false);
      navigation.navigate(
        'Preview',
        createPreviewParams(formatPlan, {
          filePath: recording.filePath,
          startedAt: recording.startedAt,
          durationMs: recording.durationMs,
          comment: commentRef.current,
          resolution: videoOutput.currentResolution,
          fps: sessionFpsRef.current,
        }),
      );
    },
    [formatPlan, navigation, videoOutput],
  );

  const handleRecordingError = useCallback(() => {
    setErrorMessage('録画に失敗しました');
  }, []);

  const { isRecording, elapsedMs, start, stop } = useVideoRecorder({
    videoOutput,
    canRecord,
    isFocused,
    onFinished: handleRecordingFinished,
    onError: handleRecordingError,
  });

  useEffect(() => {
    if (isRecording) {
      return;
    }

    setClock(formatClock(new Date()));

    const timer = setInterval(() => {
      setClock(formatClock(new Date()));
    }, 1000);

    return () => clearInterval(timer);
  }, [isRecording]);

  const handleCameraStarted = useCallback(() => {
    setIsSessionReady(true);
    setErrorMessage(null);
  }, []);

  const handleCameraStopped = useCallback(() => {
    setIsSessionReady(false);
  }, []);

  const handleCameraError = useCallback(() => {
    setIsSessionReady(false);
    setErrorMessage('カメラを起動できませんでした');
  }, []);

  const handleFlip = useCallback(() => {
    if (isRecording) {
      return;
    }

    setIsSessionReady(false);
    sessionFpsRef.current = undefined;
    resetZoom();
    setPosition((current) => (current === 'back' ? 'front' : 'back'));
  }, [isRecording, resetZoom]);

  const handleStartRecording = useCallback(() => {
    recordingClockRef.current = formatClock(new Date());
    recordingTextOverlaySettingsRef.current = getTextOverlaySettings();
    setErrorMessage(null);
    void start();
  }, [start]);

  const handleStopRecording = useCallback(() => {
    void stop();
  }, [stop]);

  const handleClose = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  if (permissions === null) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <HeaderBar title="撮影" onBack={() => navigation.goBack()} />
        <CaptureMessage title="準備中" body="カメラとマイクの権限を確認しています。" />
      </View>
    );
  }

  if (permissionsBlocked) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <HeaderBar title="撮影" onBack={() => navigation.goBack()} />
        <CaptureMessage
          title={CAPTURE_BLOCKED_TITLE}
          body={CAPTURE_BLOCKED_BODY}
        >
          <PrimaryButton label="設定を開く" onPress={() => void Linking.openSettings()} />
        </CaptureMessage>
      </View>
    );
  }

  if (permissionsUnavailable) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <HeaderBar title="撮影" onBack={() => navigation.goBack()} />
        <CaptureMessage
          title={CAPTURE_UNAVAILABLE_TITLE}
          body={CAPTURE_UNAVAILABLE_BODY}
        />
      </View>
    );
  }

  if (!permissionsGranted) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <HeaderBar title="撮影" onBack={() => navigation.goBack()} />
        <CaptureMessage
          title={CAPTURE_PERMISSION_TITLE}
          body={CAPTURE_PERMISSION_CAMERA_BODY}
        >
          <PrimaryButton label="許可する" loading={requesting} onPress={() => void request()} />
        </CaptureMessage>
      </View>
    );
  }

  if (device === undefined) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <HeaderBar title="撮影" onBack={() => navigation.goBack()} />
        <CaptureMessage
          title={deviceWaitExpired ? 'カメラが見つかりません' : '準備中'}
          body={
            deviceWaitExpired
              ? '使用できるカメラが見つかりませんでした。端末のカメラを確認してください。'
              : 'カメラを準備しています。'
          }
        >
          {position === 'front' ? (
            <PrimaryButton
              label="背面カメラに切り替える"
              onPress={() => {
                setDeviceWaitExpired(false);
                setPosition('back');
              }}
            />
          ) : null}
        </CaptureMessage>
      </View>
    );
  }

  const overlayTime = isRecording ? recordingClockRef.current : clock;
  const recordingTextOverlaySettings = recordingTextOverlaySettingsRef.current;
  const overlaySettings =
    isRecording && recordingTextOverlaySettings !== null
      ? recordingTextOverlaySettings
      : textOverlaySettings;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={cameraActive}
        outputs={cameraOutputs}
        constraints={formatPlan.constraints}
        onSessionConfigSelected={handleSessionConfigSelected}
        onStarted={handleCameraStarted}
        onStopped={handleCameraStopped}
        onError={handleCameraError}
        zoom={zoom}
        resizeMode="cover"
        implementationMode="compatible"
      />
      <View
        pointerEvents={canZoom ? 'auto' : 'none'}
        style={styles.gestureLayer}
        onStartShouldSetResponder={shouldHandleZoomGesture}
        onMoveShouldSetResponder={shouldHandleZoomGesture}
        onResponderGrant={handleZoomGestureStart}
        onResponderMove={handleZoomGestureMove}
        onResponderRelease={handleZoomGestureEnd}
        onResponderTerminate={handleZoomGestureEnd}
      />
      <TextOverlay time={overlayTime} comment={comment} settings={overlaySettings} />
      {badgeVisible ? (
        <ZoomBadge label={badgeLabel} top={insets.top + 16} opacity={badgeOpacity} />
      ) : null}
      <View pointerEvents="box-none" style={[styles.topArea, { paddingTop: insets.top + 12 }]}>
        <View style={styles.topRow}>
          <SquareButton
            accessibilityLabel="撮影画面を閉じる"
            onPress={handleClose}
            disabled={isRecording}
          >
            <X size={24} color={neo.ink} />
          </SquareButton>
          <SquareButton
            accessibilityLabel="コメントを入力"
            onPress={handleOpenComment}
            disabled={!canRecord}
          >
            <MessageSquare size={24} color={neo.ink} />
          </SquareButton>
        </View>
      </View>
      <View style={[styles.rail, { top: insets.top + 72 }]}>
        <SquareButton
          accessibilityLabel="前後カメラを切り替える"
          onPress={handleFlip}
          disabled={isRecording || !isSessionReady}
        >
          <SwitchCamera size={24} color={neo.ink} />
        </SquareButton>
        {ZOOM_PRESETS.map((preset) => {
          const active = Math.abs(zoom - preset) < 0.01;
          const disabled =
            !canZoom || preset < zoomBounds.min || preset > zoomBounds.max;

          return (
            <SquareButton
              key={preset}
              accessibilityLabel={`ズーム ${preset}倍`}
              onPress={() => selectZoomPreset(preset)}
              disabled={disabled}
              active={active}
            >
              <Text style={styles.zoomText}>{preset}x</Text>
            </SquareButton>
          );
        })}
      </View>
      <View
        pointerEvents="box-none"
        style={[styles.bottomArea, { paddingBottom: insets.bottom + 24 }]}
      >
        {errorMessage !== null ? <Text style={styles.errorChip}>{errorMessage}</Text> : null}
        {isRecording ? (
          <View style={styles.recordingPanel}>
            <View style={styles.timerChip}>
              <View style={styles.recordingDot} />
              <Text style={styles.timerText}>{formatRecordingTimer(elapsedMs)}</Text>
            </View>
            <Pressable
              accessibilityLabel="録画を停止"
              accessibilityRole="button"
              onPress={handleStopRecording}
              style={({ pressed }) => [
                styles.stopButton,
                pressed && styles.captureButtonPressed,
              ]}
            >
              <View style={styles.stopGlyph} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.recordingPanel}>
            <Pressable
              accessibilityLabel="録画を開始"
              accessibilityRole="button"
              accessibilityState={{ disabled: !canRecord }}
              disabled={!canRecord}
              onPress={handleStartRecording}
              style={({ pressed }) => [
                styles.recordButton,
                !canRecord && styles.captureButtonDisabled,
                pressed && styles.captureButtonPressed,
              ]}
            >
              <View style={styles.recordGlyph} />
            </Pressable>
            <Text style={styles.captureHint}>{RECORDING_MAX_DURATION_LABEL}</Text>
          </View>
        )}
      </View>
      <CommentModal
        visible={commentModalVisible}
        initialComment={comment}
        onSubmit={handleCommentSubmit}
        onCancel={handleCommentCancel}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: neo.canvas,
  },
  messageContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  messageCard: {
    width: '100%',
    maxWidth: 360,
    padding: 24,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_CARD,
  },
  messageTitle: {
    fontSize: 20,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    marginBottom: 12,
  },
  messageBody: {
    fontSize: 15,
    lineHeight: 24,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  messageActions: {
    marginTop: 20,
  },
  gestureLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  topArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rail: {
    position: 'absolute',
    right: 16,
    alignItems: 'center',
    gap: 10,
  },
  squareButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_STICKER,
  },
  squareButtonActive: {
    backgroundColor: neo.sun,
  },
  squareButtonDisabled: {
    opacity: 0.45,
  },
  squareButtonPressed: {
    transform: [{ translateX: 2 }, { translateY: 2 }],
    boxShadow: SHADOW_PRESSED,
  },
  zoomText: {
    fontSize: 15,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  bottomArea: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    gap: 12,
  },
  errorChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: neo.coral,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_STICKER,
    fontSize: 14,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    overflow: 'hidden',
  },
  recordingPanel: {
    alignItems: 'center',
    gap: 14,
  },
  timerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_STICKER,
  },
  recordingDot: {
    width: 12,
    height: 12,
    backgroundColor: neo.coral,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 2,
  },
  timerText: {
    fontSize: 18,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
  },
  recordButton: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.coral,
    borderWidth: 4,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_BUTTON,
  },
  stopButton: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.surface,
    borderWidth: 4,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_BUTTON,
  },
  captureButtonDisabled: {
    opacity: 0.45,
  },
  captureButtonPressed: {
    transform: [{ translateX: 4 }, { translateY: 4 }],
    boxShadow: SHADOW_PRESSED,
  },
  recordGlyph: {
    width: 32,
    height: 32,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 2,
  },
  stopGlyph: {
    width: 30,
    height: 30,
    backgroundColor: neo.coral,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 2,
  },
  captureHint: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: neo.surface,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 4,
    fontSize: 13,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    overflow: 'hidden',
  },
});
