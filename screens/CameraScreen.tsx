import type { ReactNode } from 'react';
import type { CameraSessionConfig } from 'react-native-vision-camera';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Keyboard,
  Linking,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Clock from 'lucide-react-native/icons/clock';
import SwitchCamera from 'lucide-react-native/icons/switch-camera';
import X from 'lucide-react-native/icons/x';
import { Camera, useCameraDevice, useVideoOutput } from 'react-native-vision-camera';
import {
  RECORDING_MAX_DURATION_SECONDS,
  createPreviewParams,
  createRecordingFormatPlan,
} from '../camera/recordingFormat';
import { ZOOM_PRESETS, clampZoom, getZoomBounds } from '../camera/zoom';
import HeaderBar from '../components/ui/HeaderBar';
import PrimaryButton from '../components/ui/PrimaryButton';
import { useCapturePermissions } from '../hooks/useCapturePermissions';
import { useVideoRecorder, type VideoRecording } from '../hooks/useVideoRecorder';
import { neo } from '../theme/colors';
import { SHADOW_BUTTON, SHADOW_CARD, SHADOW_PRESSED, SHADOW_STICKER } from '../theme/shadows';
import type { ScreenProps } from '../types/navigation';

const CAMERA_POSITIONS = ['back', 'front'] as const;

const formatClock = (date: Date) => {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${hours}:${minutes}`;
};

const formatElapsed = (elapsedMs: number) =>
  (Math.min(elapsedMs, RECORDING_MAX_DURATION_SECONDS * 1000) / 1000).toFixed(1);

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
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const { permissions, requesting, request } = useCapturePermissions();
  const [position, setPosition] = useState<(typeof CAMERA_POSITIONS)[number]>('back');
  const [comment, setComment] = useState('');
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const [appIsActive, setAppIsActive] = useState(() => AppState.currentState === 'active');
  const [isSessionReady, setIsSessionReady] = useState(false);
  const [deviceWaitExpired, setDeviceWaitExpired] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  const commentRef = useRef(comment);
  const sessionFpsRef = useRef<number | undefined>(undefined);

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
  const zoomBounds = useMemo(() => getZoomBounds(device), [device]);

  const cameraPermission = permissions?.camera;
  const microphonePermission = permissions?.microphone;
  const permissionsGranted =
    cameraPermission === 'granted' && microphonePermission === 'granted';
  const permissionsBlocked =
    cameraPermission === 'blocked' || microphonePermission === 'blocked';
  const permissionsUnavailable =
    cameraPermission === 'unavailable' || microphonePermission === 'unavailable';
  const cameraActive = isFocused && appIsActive && permissionsGranted;

  useEffect(() => {
    commentRef.current = comment;
  }, [comment]);

  useEffect(() => {
    setZoom((current) => clampZoom(current, zoomBounds));
  }, [zoomBounds]);

  useEffect(() => {
    const timer = setInterval(() => {
      setClock(formatClock(new Date()));
    }, 1000);

    return () => clearInterval(timer);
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
    canRecord: cameraActive && isSessionReady,
    isFocused,
    onFinished: handleRecordingFinished,
    onError: handleRecordingError,
  });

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
    setZoom(1);
    setPosition((current) => (current === 'back' ? 'front' : 'back'));
  }, [isRecording]);

  const handleSelectZoom = useCallback(
    (preset: number) => {
      setZoom(clampZoom(preset, zoomBounds));
    },
    [zoomBounds],
  );

  const handleStartRecording = useCallback(() => {
    Keyboard.dismiss();
    setErrorMessage(null);
    void start();
  }, [start]);

  const handleStopRecording = useCallback(() => {
    void stop();
  }, [stop]);

  const handleClose = useCallback(() => {
    void stop({ discard: true });
    navigation.goBack();
  }, [navigation, stop]);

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
          title="カメラとマイクを許可してください"
          body="端末の設定で doken のカメラとマイクへのアクセスを許可してください。"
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
          title="この端末では撮影できません"
          body="カメラまたはマイクを利用できないため、撮影画面を開けません。"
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
          title="カメラとマイクの許可が必要です"
          body="撮影にはカメラとマイクの使用許可が必要です。5秒のクリップを撮るために両方を許可してください。"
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

  const canRecord = cameraActive && isSessionReady;
  const canZoom = isSessionReady;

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
      <View pointerEvents="box-none" style={[styles.topArea, { paddingTop: insets.top + 12 }]}>
        <View style={styles.topRow}>
          <View style={styles.clockChip}>
            <Clock size={18} color={neo.ink} />
            <Text style={styles.clockText}>{clock}</Text>
          </View>
          <SquareButton accessibilityLabel="撮影画面を閉じる" onPress={handleClose}>
            <X size={24} color={neo.ink} />
          </SquareButton>
        </View>
        <TextInput
          accessibilityLabel="録画前のコメント"
          style={[styles.commentInput, isRecording && styles.commentInputLocked]}
          value={comment}
          onChangeText={setComment}
          editable={!isRecording}
          placeholder="コメント（任意）"
          placeholderTextColor={neo.inkMuted}
          maxLength={200}
          returnKeyType="done"
        />
      </View>
      <View style={[styles.rail, { top: insets.top + 152 }]}>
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
              onPress={() => handleSelectZoom(preset)}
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
              <Text style={styles.timerText}>{formatElapsed(elapsedMs)}s</Text>
              <Text style={styles.timerLimit}>/ {RECORDING_MAX_DURATION_SECONDS}s</Text>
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
            <Text style={styles.captureHint}>最大5秒</Text>
          </View>
        )}
      </View>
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
    fontFamily: 'FORMUDPGothic-Bold',
    marginBottom: 12,
  },
  messageBody: {
    fontSize: 15,
    lineHeight: 24,
    color: neo.inkMuted,
    fontFamily: 'FORMUDPGothic-Regular',
  },
  messageActions: {
    marginTop: 20,
  },
  topArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  clockChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: neo.sun,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_STICKER,
  },
  clockText: {
    fontSize: 18,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
    fontVariant: ['tabular-nums'],
  },
  commentInput: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_STICKER,
    fontSize: 16,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Regular',
  },
  commentInputLocked: {
    backgroundColor: neo.surfaceMuted,
    color: neo.inkMuted,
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
    fontFamily: 'FORMUDPGothic-Bold',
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
    fontFamily: 'FORMUDPGothic-Bold',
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
    fontFamily: 'FORMUDPGothic-Bold',
    fontVariant: ['tabular-nums'],
  },
  timerLimit: {
    fontSize: 14,
    color: neo.inkMuted,
    fontFamily: 'FORMUDPGothic-Regular',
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
    fontFamily: 'FORMUDPGothic-Bold',
    overflow: 'hidden',
  },
});
