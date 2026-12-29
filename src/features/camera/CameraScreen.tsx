import type { ReactNode } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import type { CameraRef, CameraSessionConfig } from 'react-native-vision-camera';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SwitchCamera from 'lucide-react-native/icons/switch-camera';
import X from 'lucide-react-native/icons/x';
import { Camera, useCameraDevice } from 'react-native-vision-camera';
import { CAMERA_ZOOM_FAILURE_MESSAGE, describeCameraFailure } from './cameraFailure';
import {
  createPreviewParams,
  createRecordingFormatPlan,
  formatRecordingTimer,
  RECORDING_MAX_DURATION_SECONDS,
} from './recordingFormat';
import { CAMERA_OUTPUT_ORIENTATION_SOURCE, pinCameraOutputOrientation } from './screenMode';
import type { CameraControlDefinition } from './previewFrame';
import {
  CONTROL_GAP,
  CONTROLS_EDGE_OFFSET,
  fitPreviewFrame,
  getErrorChipMaxWidth,
  getLandscapeOverlayOffset,
  getPreviewAspectRatio,
  getPreviewBands,
  isLandscapeScreen,
  layoutCameraControls,
  RECORD_BUTTON_SIZE,
  SQUARE_BUTTON_SIZE,
} from './previewFrame';
import { ZOOM_PRESETS } from './zoom';
import CommentModal from '../../shared/ui/CommentModal';
import { commentIcon } from '../../shared/ui/commentIcon';
import TextOverlay from './components/TextOverlay';
import ZoomBadge from './components/ZoomBadge';
import HeaderBar from '../../shared/ui/HeaderBar';
import MessageCard from '../../shared/ui/MessageCard';
import PrimaryButton from '../../shared/ui/PrimaryButton';
import { useCameraScreenMode } from './useCameraScreenMode';
import { useCameraZoom } from './useCameraZoom';
import { useCapturePermissions } from './useCapturePermissions';
import { useRecordingFormats } from './useRecordingFormats';
import { useRecordingVideoOutput } from './useRecordingVideoOutput';
import { useVideoRecorder, type VideoRecording } from './useVideoRecorder';
import { getPreviewDraft } from '../../shared/storage/previewDraftInstance';
import { getTextOverlaySettings } from '../../shared/storage/settings';
import { neo } from '../../shared/theme/colors';
import { FRAME_BORDER_STYLE } from '../../shared/theme/styles';
import type { PreviewParams, ScreenProps } from '../../shared/types/navigation';
import type { TextOverlaySettings } from '../../shared/types/settings';
import { FORM_UDP_GOTHIC_BOLD } from '../../shared/theme/fonts';
import { formatClock } from '../../shared/utils/format';
import {
  CAPTURE_BLOCKED_BODY,
  CAPTURE_BLOCKED_TITLE,
  CAPTURE_PERMISSION_CAMERA_BODY,
  CAPTURE_PERMISSION_TITLE,
  CAPTURE_UNAVAILABLE_BODY,
  CAPTURE_UNAVAILABLE_TITLE,
} from '../../shared/permissions/guidance';
import { resolveCaptureAccess } from './cameraEntry';

const CAMERA_POSITIONS = ['back', 'front'] as const;

const TOP_AREA_PADDING_TOP = 12;
const CAMERA_STOP_TIMEOUT_MS = 800;
const CONTROL_FONT_SIZE = 15;
const RECORD_GLYPH_SIZE = 32;
const STOP_GLYPH_SIZE = 30;

type CameraControl = CameraControlDefinition & {
  accessibilityLabel: string;
  onPress: () => void;
  disabled: boolean;
  active?: boolean;
  renderContent: (scale: number) => ReactNode;
};

const SquareButton = ({
  accessibilityLabel,
  onPress,
  size = SQUARE_BUTTON_SIZE,
  disabled = false,
  active = false,
  children,
}: {
  accessibilityLabel: string;
  size?: number;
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
      { width: size, height: size },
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
  const screen = useWindowDimensions();
  const isFocused = useIsFocused();
  const { permissions, requesting, request } = useCapturePermissions();
  const [position, setPosition] = useState<(typeof CAMERA_POSITIONS)[number]>('back');
  const [comment, setComment] = useState('');
  const [commentModalVisible, setCommentModalVisible] = useState(false);
  const [unlimitedRecording, setUnlimitedRecording] = useState(false);
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const [appIsActive, setAppIsActive] = useState(() => AppState.currentState === 'active');
  const [isSessionReady, setIsSessionReady] = useState(false);
  const [cameraStopPending, setCameraStopPending] = useState(false);
  const [deviceWaitExpired, setDeviceWaitExpired] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorAreaHeight, setErrorAreaHeight] = useState(0);

  const textOverlaySettings = getTextOverlaySettings();

  const commentRef = useRef(comment);
  const sessionFpsRef = useRef<number | undefined>(undefined);
  const recordingClockRef = useRef(clock);
  const recordingTextOverlaySettingsRef = useRef<TextOverlaySettings | null>(null);
  const sessionReadyRef = useRef(false);
  const pendingPreviewRef = useRef<PreviewParams | null>(null);
  const stopGenerationRef = useRef(0);
  const activeStopGenerationRef = useRef(0);
  const cameraStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
  const cameraActive = isFocused && appIsActive && permissionsGranted && !cameraStopPending;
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

  const clearCameraStopTimer = useCallback(() => {
    if (cameraStopTimerRef.current !== null) {
      clearTimeout(cameraStopTimerRef.current);
      cameraStopTimerRef.current = null;
    }
  }, []);

  const resetPendingPreview = useCallback(() => {
    pendingPreviewRef.current = null;
    activeStopGenerationRef.current = 0;
    clearCameraStopTimer();
  }, [clearCameraStopTimer]);

  const clearPendingPreview = useCallback(() => {
    const pending = pendingPreviewRef.current;

    resetPendingPreview();

    if (pending !== null) {
      void getPreviewDraft()
        .discard(pending.uri)
        .catch(() => undefined);
    }
  }, [resetPendingPreview]);

  const completePreviewTransition = useCallback(
    (generation?: number) => {
      if (generation !== undefined && generation !== activeStopGenerationRef.current) {
        return;
      }

      const params = pendingPreviewRef.current;

      if (params === null) {
        return;
      }

      resetPendingPreview();

      navigation.navigate('Preview', params);
      getPreviewDraft().remember(params);
    },
    [navigation, resetPendingPreview],
  );

  useEffect(() => clearPendingPreview, [clearPendingPreview]);

  useEffect(() => {
    if (!isFocused) {
      return;
    }

    clearPendingPreview();
    setCameraStopPending(false);
  }, [clearPendingPreview, isFocused]);

  useEffect(() => {
    if (!cameraStopPending) {
      return undefined;
    }

    stopGenerationRef.current += 1;
    const generation = stopGenerationRef.current;
    activeStopGenerationRef.current = generation;
    cameraStopTimerRef.current = setTimeout(
      () => completePreviewTransition(generation),
      CAMERA_STOP_TIMEOUT_MS,
    );

    return clearCameraStopTimer;
  }, [cameraStopPending, clearCameraStopTimer, completePreviewTransition]);

  const handleRecordingFinished = useCallback(
    (recording: VideoRecording) => {
      setCommentModalVisible(false);

      if (pendingPreviewRef.current !== null) {
        return;
      }

      const params = createPreviewParams(formatPlan, {
        filePath: recording.filePath,
        startedAt: recording.startedAt,
        durationMs: recording.durationMs,
        comment: commentRef.current,
        resolution: videoOutput.currentResolution,
        fps: sessionFpsRef.current,
      });

      pendingPreviewRef.current = params;

      if (!sessionReadyRef.current) {
        completePreviewTransition();
        return;
      }

      setCameraStopPending(true);
    },
    [completePreviewTransition, formatPlan, videoOutput],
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

    const generation = activeStopGenerationRef.current;

    if (generation === 0) {
      return;
    }

    completePreviewTransition(generation);
  }, [completePreviewTransition]);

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
    clearPendingPreview();
    navigation.goBack();
  }, [clearPendingPreview, navigation]);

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

  const cameraReady = device !== undefined && formats !== undefined;
  const deviceUnavailable = device === undefined && deviceWaitExpired;
  const recordingBusy = isRecording || isStarting;
  const displayUnlimited = recordingBusy ? acceptedUnlimited : unlimitedRecording;
  const overlayTime = isRecording ? recordingClockRef.current : clock;
  const recordingTextOverlaySettings = recordingTextOverlaySettingsRef.current;
  const overlaySettings = isRecording ? recordingTextOverlaySettings! : textOverlaySettings;
  const CommentIcon = commentIcon(comment);

  const landscape = isLandscapeScreen(screen);
  const frame = fitPreviewFrame(
    screen,
    getPreviewBands(insets, landscape),
    getPreviewAspectRatio(formatPlan.targetResolution, landscape),
  );
  const frameBottom = frame.top + frame.height;
  const controlDefinitions: CameraControl[] = [
    {
      key: 'comment',
      placement: 'aboveRecord',
      accessibilityLabel: 'コメントを入力',
      onPress: handleOpenComment,
      disabled: !canRecord || isRecording,
      renderContent: (scale) => <CommentIcon size={24 * scale} color={neo.ink} />,
    },
    {
      key: 'flip',
      placement: 'aboveRecord',
      accessibilityLabel: '前後カメラを切り替える',
      onPress: handleFlip,
      disabled: isRecording || !isSessionReady,
      renderContent: (scale) => <SwitchCamera size={24 * scale} color={neo.ink} />,
    },
    ...ZOOM_PRESETS.map((preset): CameraControl => ({
      key: `zoom-${preset}`,
      placement: 'zoom',
      accessibilityLabel: `ズーム ${preset}倍`,
      onPress: () => selectZoomPreset(preset),
      disabled: !canZoom || preset < zoomBounds.min || preset > zoomBounds.max,
      active: Math.abs(zoom - preset) < 0.01,
      renderContent: () => (
        <Text style={styles.controlText}>
          <Text style={preset === 1 ? styles.tabularOneTightened : undefined}>{preset}</Text>x
        </Text>
      ),
    })),
    {
      key: 'unlimited',
      placement: 'belowRecord',
      accessibilityLabel: `無制限録画 ${unlimitedRecording ? 'オン' : 'オフ'}`,
      onPress: handleToggleUnlimited,
      disabled: recordingBusy,
      active: unlimitedRecording,
      renderContent: (scale) => (
        <Text style={[styles.controlText, { fontSize: CONTROL_FONT_SIZE * scale }]}>
          {unlimitedRecording ? '∞' : `${RECORDING_MAX_DURATION_SECONDS}s`}
        </Text>
      ),
    },
  ];
  const controlLayout = layoutCameraControls(screen, insets, frame, controlDefinitions);
  const recordRect = controlLayout.column?.record;
  const recordSize = recordRect?.width ?? RECORD_BUTTON_SIZE;
  const recordScale = recordSize / RECORD_BUTTON_SIZE;
  const overlayOffset = landscape
    ? getLandscapeOverlayOffset(screen, insets, frame)
    : { left: CONTROLS_EDGE_OFFSET, bottom: CONTROLS_EDGE_OFFSET };
  const errorChipMaxWidth = getErrorChipMaxWidth(frame, controlLayout);
  const badgeBottom =
    overlayOffset.bottom + (errorAreaHeight > 0 ? errorAreaHeight + CONTROL_GAP : 0);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={[styles.previewFrame, frame]}>
        {cameraReady ? (
          <>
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
              style={StyleSheet.absoluteFill}
              onStartShouldSetResponder={shouldHandleZoomGesture}
              onMoveShouldSetResponder={shouldHandleZoomGesture}
              onResponderGrant={handleZoomGestureStart}
              onResponderMove={handleZoomGestureMove}
              onResponderRelease={handleZoomGestureEnd}
              onResponderTerminate={handleZoomGestureEnd}
            />
            <TextOverlay time={overlayTime} comment={comment} settings={overlaySettings} />
            {badgeVisible ? (
              <ZoomBadge
                label={badgeLabel}
                left={overlayOffset.left}
                bottom={badgeBottom}
                opacity={badgeOpacity}
              />
            ) : null}
            <View
              pointerEvents="box-none"
              style={[styles.errorArea, { bottom: overlayOffset.bottom }]}
              onLayout={handleErrorAreaLayout}
            >
              {errorMessage !== null ? (
                <Text style={[styles.errorChip, { maxWidth: errorChipMaxWidth }]}>
                  {errorMessage}
                </Text>
              ) : null}
            </View>
          </>
        ) : null}
      </View>
      {cameraReady ? null : (
        <View pointerEvents="box-none" style={[styles.previewCardLayer, frame]}>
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
        </View>
      )}
      <View
        pointerEvents="box-none"
        style={[
          styles.controlsCluster,
          {
            top: insets.top + TOP_AREA_PADDING_TOP,
            left: insets.left + CONTROLS_EDGE_OFFSET,
          },
        ]}
      >
        <SquareButton
          accessibilityLabel="撮影画面を閉じる"
          onPress={handleClose}
          disabled={isRecording}
        >
          <X size={24} color={neo.ink} />
        </SquareButton>
        {cameraReady ? (
          <View pointerEvents="none" style={styles.timerChip}>
            {isRecording ? <View style={styles.recordingDot} /> : null}
            <Text style={styles.timerText}>
              {formatRecordingTimer(elapsedMs, displayUnlimited)}
            </Text>
          </View>
        ) : null}
      </View>
      {cameraReady ? (
        <>
          {controlLayout.controls.map((control) => (
            <View
              key={control.key}
              pointerEvents="box-none"
              style={[styles.controlSlot, control.rect]}
            >
              <SquareButton
                size={control.rect.width}
                accessibilityLabel={control.accessibilityLabel}
                onPress={control.onPress}
                disabled={control.disabled}
                active={control.active}
              >
                {control.renderContent(control.rect.width / SQUARE_BUTTON_SIZE)}
              </SquareButton>
            </View>
          ))}
          <View
            pointerEvents="box-none"
            style={
              recordRect
                ? [styles.controlSlot, recordRect]
                : [
                    styles.recordDock,
                    {
                      top: frameBottom,
                      paddingRight: insets.right,
                      paddingBottom: insets.bottom,
                      paddingLeft: insets.left,
                    },
                  ]
            }
          >
            {isRecording ? (
              <Pressable
                accessibilityLabel="録画を停止"
                accessibilityRole="button"
                onPress={handleStopRecording}
                style={({ pressed }) => [
                  styles.stopButton,
                  { width: recordSize, height: recordSize },
                  pressed && styles.captureButtonPressed,
                ]}
              >
                <View
                  style={[
                    styles.stopGlyph,
                    {
                      width: STOP_GLYPH_SIZE * recordScale,
                      height: STOP_GLYPH_SIZE * recordScale,
                    },
                  ]}
                />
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
                  { width: recordSize, height: recordSize },
                  !canRecord && styles.captureButtonDisabled,
                  pressed && styles.captureButtonPressed,
                ]}
              >
                <View
                  style={[
                    styles.recordGlyph,
                    {
                      width: RECORD_GLYPH_SIZE * recordScale,
                      height: RECORD_GLYPH_SIZE * recordScale,
                    },
                  ]}
                />
              </Pressable>
            )}
          </View>
        </>
      ) : null}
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
  previewFrame: {
    position: 'absolute',
    overflow: 'hidden',
  },
  previewCardLayer: {
    position: 'absolute',
  },
  controlsCluster: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: CONTROL_GAP,
  },
  controlSlot: {
    position: 'absolute',
  },
  squareButton: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.surface,
    ...FRAME_BORDER_STYLE,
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
    fontSize: CONTROL_FONT_SIZE,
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
    paddingHorizontal: CONTROLS_EDGE_OFFSET,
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
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.canvas,
  },
  timerChip: {
    height: SQUARE_BUTTON_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    backgroundColor: neo.surface,
    ...FRAME_BORDER_STYLE,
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
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.coral,
    borderWidth: 4,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  stopButton: {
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
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 2,
  },
  stopGlyph: {
    backgroundColor: neo.coral,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 2,
  },
});
