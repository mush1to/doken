import type { ReactNode } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import type { CameraRef, CameraSessionConfig } from 'react-native-vision-camera';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SwitchCamera from 'lucide-react-native/icons/switch-camera';
import X from 'lucide-react-native/icons/x';
import { Camera, useCameraDevice } from 'react-native-vision-camera';
import { CAMERA_ZOOM_FAILURE_MESSAGE, describeCameraFailure } from '../camera/cameraFailure';
import {
  createPreviewParams,
  createRecordingFormatPlan,
  formatRecordingTimer,
  RECORDING_MAX_DURATION_SECONDS,
} from '../camera/recordingFormat';
import { CAMERA_OUTPUT_ORIENTATION_SOURCE, pinCameraOutputOrientation } from '../camera/screenMode';
import { ZOOM_PRESETS } from '../camera/zoom';
import CommentModal from '../components/CommentModal';
import { commentIcon } from '../components/ui/commentIcon';
import TextOverlay from '../components/camera/TextOverlay';
import ZoomBadge from '../components/camera/ZoomBadge';
import HeaderBar from '../components/ui/HeaderBar';
import MessageCard from '../components/ui/MessageCard';
import PrimaryButton from '../components/ui/PrimaryButton';
import { useCameraScreenMode } from '../hooks/useCameraScreenMode';
import { useCameraZoom } from '../hooks/useCameraZoom';
import { useCapturePermissions } from '../hooks/useCapturePermissions';
import { useRecordingFormats } from '../hooks/useRecordingFormats';
import { useRecordingVideoOutput } from '../hooks/useRecordingVideoOutput';
import { useVideoRecorder, type VideoRecording } from '../hooks/useVideoRecorder';
import { getTextOverlaySettings } from '../storage/settings';
import { neo } from '../theme/colors';
import type { ScreenProps } from '../types/navigation';
import type { TextOverlaySettings } from '../types/settings';
import { FORM_UDP_GOTHIC_BOLD } from '../theme/fonts';
import { formatClock } from '../utils/format';
import {
  CAPTURE_BLOCKED_BODY,
  CAPTURE_BLOCKED_TITLE,
  CAPTURE_PERMISSION_CAMERA_BODY,
  CAPTURE_PERMISSION_TITLE,
  CAPTURE_UNAVAILABLE_BODY,
  CAPTURE_UNAVAILABLE_TITLE,
} from '../permissions/guidance';
import { resolveCaptureAccess } from '../camera/cameraEntry';

const CAMERA_POSITIONS = ['back', 'front'] as const;

const CONTROLS_EDGE_OFFSET = 16;
const RECORD_BUTTON_SIZE = 84;
const SQUARE_BUTTON_SIZE = 44;
const CONTROL_GAP = 10;
const TOP_AREA_PADDING_TOP = 12;
const ERROR_AREA_BOTTOM = 24;
const RAIL_EDGE_OFFSET = CONTROLS_EDGE_OFFSET + RECORD_BUTTON_SIZE + 12;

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

const CaptureNotice = ({ onBack, children }: { onBack: () => void; children: ReactNode }) => (
  <View style={styles.container}>
    <StatusBar barStyle="dark-content" />
    <HeaderBar title="撮影" onBack={onBack} />
    {children}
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
  const [unlimitedRecording, setUnlimitedRecording] = useState(false);
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const [appIsActive, setAppIsActive] = useState(() => AppState.currentState === 'active');
  const [isSessionReady, setIsSessionReady] = useState(false);
  const [deviceWaitExpired, setDeviceWaitExpired] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorAreaHeight, setErrorAreaHeight] = useState(0);

  const textOverlaySettings = getTextOverlaySettings();

  const commentRef = useRef(comment);
  const sessionFpsRef = useRef<number | undefined>(undefined);
  const recordingClockRef = useRef(clock);
  const recordingTextOverlaySettingsRef = useRef<TextOverlaySettings | null>(null);
  const sessionReadyRef = useRef(false);
  const cameraRef = useRef<CameraRef>(null);

  const device = useCameraDevice(position);
  const formats = useRecordingFormats(position);
  const formatPlan = useMemo(() => createRecordingFormatPlan(formats ?? []), [formats]);
  const videoOutput = useRecordingVideoOutput(formatPlan.targetResolution);
  const cameraOutputs = useMemo(() => pinCameraOutputOrientation([videoOutput]), [videoOutput]);

  const captureAccess = permissions === null ? null : resolveCaptureAccess(permissions);
  const permissionsGranted = captureAccess === 'granted';
  const permissionsBlocked = captureAccess === 'blocked';
  const permissionsUnavailable = captureAccess === 'unavailable';
  const cameraActive = isFocused && appIsActive && permissionsGranted;
  const canRecord = cameraActive && isSessionReady;
  const canZoom = isSessionReady;

  const applyCameraZoom = useCallback(async (value: number) => {
    const controller = cameraRef.current?.controller;

    if (controller === undefined) {
      return;
    }

    await controller.setZoom(value);
  }, []);

  const readAppliedZoom = useCallback(() => cameraRef.current?.controller?.zoom, []);

  const handleZoomError = useCallback(() => {
    setErrorMessage(CAMERA_ZOOM_FAILURE_MESSAGE);
  }, []);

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
  } = useCameraZoom({
    device,
    canZoom,
    applyZoom: applyCameraZoom,
    readAppliedZoom,
    onError: handleZoomError,
  });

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

  const handleToggleUnlimited = useCallback(() => {
    setUnlimitedRecording((current) => !current);
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setAppIsActive(state === 'active');
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!isFocused) {
      setUnlimitedRecording(false);
    }
  }, [isFocused]);

  useEffect(() => {
    if (device !== undefined) {
      setDeviceWaitExpired(false);

      return undefined;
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

  const { isRecording, isStarting, acceptedUnlimited, elapsedMs, start, stop } = useVideoRecorder({
    videoOutput,
    canRecord,
    isFocused,
    onFinished: handleRecordingFinished,
    onError: handleRecordingError,
  });

  useEffect(() => {
    if (isRecording) {
      return undefined;
    }

    setClock(formatClock(new Date()));

    const timer = setInterval(() => {
      setClock(formatClock(new Date()));
    }, 1000);

    return () => clearInterval(timer);
  }, [isRecording]);

  const handleCameraStarted = useCallback(() => {
    sessionReadyRef.current = true;
    setIsSessionReady(true);
    setErrorMessage(null);
  }, []);

  const handleCameraStopped = useCallback(() => {
    sessionReadyRef.current = false;
    setIsSessionReady(false);
  }, []);

  const handleCameraError = useCallback((error: Error) => {
    const sessionReady = sessionReadyRef.current;
    sessionReadyRef.current = false;
    setIsSessionReady(false);
    setErrorMessage(describeCameraFailure(error, sessionReady));
  }, []);

  const handleErrorAreaLayout = useCallback((event: LayoutChangeEvent) => {
    const { height } = event.nativeEvent.layout;

    setErrorAreaHeight((current) => (current === height ? current : height));
  }, []);

  const handleFlip = useCallback(() => {
    if (isRecording) {
      return;
    }

    sessionReadyRef.current = false;
    setIsSessionReady(false);
    sessionFpsRef.current = undefined;
    resetZoom();
    setPosition((current) => (current === 'back' ? 'front' : 'back'));
  }, [isRecording, resetZoom]);

  const handleStartRecording = useCallback(() => {
    recordingClockRef.current = formatClock(new Date());
    recordingTextOverlaySettingsRef.current = getTextOverlaySettings();
    setErrorMessage(null);

    if (unlimitedRecording) {
      void start();
    } else {
      void start(RECORDING_MAX_DURATION_SECONDS);
    }
  }, [start, unlimitedRecording]);

  const handleStopRecording = useCallback(() => {
    void stop();
  }, [stop]);

  const handleClose = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  if (permissions === null) {
    return (
      <CaptureNotice onBack={handleClose}>
        <MessageCard
          variant="capture"
          title="準備中"
          body="カメラとマイクの権限を確認しています。"
        />
      </CaptureNotice>
    );
  }

  if (permissionsBlocked) {
    return (
      <CaptureNotice onBack={handleClose}>
        <MessageCard variant="capture" title={CAPTURE_BLOCKED_TITLE} body={CAPTURE_BLOCKED_BODY}>
          <PrimaryButton label="設定を開く" onPress={() => void Linking.openSettings()} />
        </MessageCard>
      </CaptureNotice>
    );
  }

  if (permissionsUnavailable) {
    return (
      <CaptureNotice onBack={handleClose}>
        <MessageCard
          variant="capture"
          title={CAPTURE_UNAVAILABLE_TITLE}
          body={CAPTURE_UNAVAILABLE_BODY}
        />
      </CaptureNotice>
    );
  }

  if (!permissionsGranted) {
    return (
      <CaptureNotice onBack={handleClose}>
        <MessageCard
          variant="capture"
          title={CAPTURE_PERMISSION_TITLE}
          body={CAPTURE_PERMISSION_CAMERA_BODY}
        >
          <PrimaryButton label="許可する" loading={requesting} onPress={() => void request()} />
        </MessageCard>
      </CaptureNotice>
    );
  }

  if (device === undefined || formats === undefined) {
    const deviceUnavailable = device === undefined && deviceWaitExpired;

    return (
      <CaptureNotice onBack={handleClose}>
        <MessageCard
          variant="capture"
          title={deviceUnavailable ? 'カメラが見つかりません' : '準備中'}
          body={
            deviceUnavailable
              ? '使用できるカメラが見つかりませんでした。端末のカメラを確認してください。'
              : 'カメラを準備しています。'
          }
        >
          {position === 'front' && device === undefined ? (
            <PrimaryButton
              label="背面カメラに切り替える"
              onPress={() => {
                setDeviceWaitExpired(false);
                setPosition('back');
              }}
            />
          ) : null}
        </MessageCard>
      </CaptureNotice>
    );
  }

  const recordingBusy = isRecording || isStarting;
  const displayUnlimited = recordingBusy ? acceptedUnlimited : unlimitedRecording;
  const overlayTime = isRecording ? recordingClockRef.current : clock;
  const recordingTextOverlaySettings = recordingTextOverlaySettingsRef.current;
  const overlaySettings = isRecording ? recordingTextOverlaySettings! : textOverlaySettings;
  const CommentIcon = commentIcon(comment);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <Camera
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={cameraActive}
        outputs={cameraOutputs}
        constraints={formatPlan.constraints}
        orientationSource={CAMERA_OUTPUT_ORIENTATION_SOURCE}
        onSessionConfigSelected={handleSessionConfigSelected}
        onStarted={handleCameraStarted}
        onStopped={handleCameraStopped}
        onError={handleCameraError}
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
      <View
        pointerEvents="none"
        style={[
          styles.overlaySafeArea,
          {
            top: insets.top,
            bottom: insets.bottom,
            left: insets.left,
            right: insets.right,
          },
        ]}
      >
        <TextOverlay time={overlayTime} comment={comment} settings={overlaySettings} />
      </View>
      {badgeVisible ? (
        <ZoomBadge
          label={badgeLabel}
          bottom={insets.bottom + ERROR_AREA_BOTTOM + errorAreaHeight + CONTROL_GAP}
          opacity={badgeOpacity}
        />
      ) : null}
      <View
        pointerEvents="box-none"
        style={[
          styles.topArea,
          {
            paddingTop: insets.top + TOP_AREA_PADDING_TOP,
            paddingLeft: insets.left + CONTROLS_EDGE_OFFSET,
            paddingRight: insets.right + CONTROLS_EDGE_OFFSET,
          },
        ]}
      >
        <View pointerEvents="box-none" style={styles.topRow}>
          <SquareButton
            accessibilityLabel="撮影画面を閉じる"
            onPress={handleClose}
            disabled={isRecording}
          >
            <X size={24} color={neo.ink} />
          </SquareButton>
          <View pointerEvents="none" style={styles.timerChip}>
            {isRecording ? <View style={styles.recordingDot} /> : null}
            <Text style={styles.timerText}>
              {formatRecordingTimer(elapsedMs, displayUnlimited)}
            </Text>
          </View>
        </View>
      </View>
      <View
        pointerEvents="box-none"
        style={[
          styles.rail,
          {
            top: insets.top,
            bottom: insets.bottom,
            right: insets.right + RAIL_EDGE_OFFSET,
          },
        ]}
      >
        <SquareButton
          accessibilityLabel="コメントを入力"
          onPress={handleOpenComment}
          disabled={!canRecord || isRecording}
        >
          <CommentIcon size={24} color={neo.ink} />
        </SquareButton>
        <SquareButton
          accessibilityLabel="前後カメラを切り替える"
          onPress={handleFlip}
          disabled={isRecording || !isSessionReady}
        >
          <SwitchCamera size={24} color={neo.ink} />
        </SquareButton>
        {ZOOM_PRESETS.map((preset) => {
          const active = Math.abs(zoom - preset) < 0.01;
          const disabled = !canZoom || preset < zoomBounds.min || preset > zoomBounds.max;

          return (
            <SquareButton
              key={preset}
              accessibilityLabel={`ズーム ${preset}倍`}
              onPress={() => selectZoomPreset(preset)}
              disabled={disabled}
              active={active}
            >
              <Text style={styles.controlText}>
                <Text style={preset === 1 ? styles.tabularOneTightened : undefined}>{preset}</Text>x
              </Text>
            </SquareButton>
          );
        })}
        <SquareButton
          accessibilityLabel={`無制限録画 ${unlimitedRecording ? 'オン' : 'オフ'}`}
          onPress={handleToggleUnlimited}
          disabled={recordingBusy}
          active={unlimitedRecording}
        >
          <Text style={styles.controlText}>
            {unlimitedRecording ? '∞' : `${RECORDING_MAX_DURATION_SECONDS}s`}
          </Text>
        </SquareButton>
      </View>
      <View
        pointerEvents="box-none"
        style={[
          styles.recordDock,
          {
            top: insets.top,
            bottom: insets.bottom,
            right: insets.right + CONTROLS_EDGE_OFFSET,
          },
        ]}
      >
        {isRecording ? (
          <Pressable
            accessibilityLabel="録画を停止"
            accessibilityRole="button"
            onPress={handleStopRecording}
            style={({ pressed }) => [styles.stopButton, pressed && styles.captureButtonPressed]}
          >
            <View style={styles.stopGlyph} />
          </Pressable>
        ) : (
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
        )}
      </View>
      <View
        pointerEvents="box-none"
        style={[
          styles.errorArea,
          {
            bottom: insets.bottom + ERROR_AREA_BOTTOM,
            paddingLeft: insets.left + CONTROLS_EDGE_OFFSET,
            paddingRight: insets.right + CONTROLS_EDGE_OFFSET,
          },
        ]}
        onLayout={handleErrorAreaLayout}
      >
        {errorMessage !== null ? <Text style={styles.errorChip}>{errorMessage}</Text> : null}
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
  gestureLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  overlaySafeArea: {
    position: 'absolute',
  },
  topArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: CONTROL_GAP,
  },
  rail: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    gap: CONTROL_GAP,
  },
  squareButton: {
    width: SQUARE_BUTTON_SIZE,
    height: SQUARE_BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  squareButtonActive: {
    backgroundColor: neo.sun,
  },
  squareButtonDisabled: {
    opacity: 0.45,
  },
  squareButtonPressed: {
    opacity: 0.6,
  },
  controlText: {
    fontSize: 15,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  tabularOneTightened: {
    letterSpacing: -3,
  },
  errorArea: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  errorChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: neo.coral,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    fontSize: 14,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    overflow: 'hidden',
  },
  recordDock: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerChip: {
    height: SQUARE_BUTTON_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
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
    width: RECORD_BUTTON_SIZE,
    height: RECORD_BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.coral,
    borderWidth: 4,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  stopButton: {
    width: RECORD_BUTTON_SIZE,
    height: RECORD_BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.surface,
    borderWidth: 4,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  captureButtonDisabled: {
    opacity: 0.45,
  },
  captureButtonPressed: {
    opacity: 0.6,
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
});
