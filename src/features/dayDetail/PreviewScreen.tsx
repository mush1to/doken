import type { OnLoadData } from 'react-native-video';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useIsFocused, usePreventRemove } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Video from 'react-native-video';
import { COMMENT_MAX_LENGTH, normalizeComment } from '../../shared/comment';
import TextOverlay from '../camera/components/TextOverlay';
import HeaderBar from '../../shared/ui/HeaderBar';
import MessageCard from '../../shared/ui/MessageCard';
import PrimaryButton from '../../shared/ui/PrimaryButton';
import SecondaryButton from '../../shared/ui/SecondaryButton';
import PreviewLeaveConfirmModal from './components/PreviewLeaveConfirmModal';
import { formatClipClock } from './dayDetailClips';
import {
  getContainedVideoFrame,
  getOverlayFrameScale,
  readFiniteSize,
  type FrameSize,
} from './playerFrame';
import { resolvePreviewLeaveAction } from './previewLeave';
import { describePreviewClip } from './previewMetadata';
import {
  buildSaveRecordingInput,
  createPreviewController,
  type PreviewController,
  type PreviewSaveStatus,
} from './previewSave';
import { recordingSourceExists, saveRecordingOnce } from '../../shared/storage/recordings';
import { removeFileQuietly } from '../../shared/storage/files';
import { useMeasuredSize } from '../../shared/hooks/useMeasuredSize';
import { getTextOverlaySettings } from '../../shared/storage/settings';
import { neo } from '../../shared/theme/colors';
import { SHADOW_CARD } from '../../shared/theme/shadows';
import type { ScreenProps } from '../../shared/types/navigation';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../../shared/theme/fonts';

type SourceState = 'checking' | 'present' | 'missing';
type PlaybackState = 'loading' | 'ready' | 'error';

export default function PreviewScreen({ navigation, route }: ScreenProps<'Preview'>) {
  const params = route.params;
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const [comment, setComment] = useState(params.comment);
  const [saveStatus, setSaveStatus] = useState<PreviewSaveStatus>('idle');
  const [discarded, setDiscarded] = useState(false);
  const [leaveConfirmVisible, setLeaveConfirmVisible] = useState(false);
  const [sourceState, setSourceState] = useState<SourceState>('checking');
  const [playbackState, setPlaybackState] = useState<PlaybackState>('loading');
  const [naturalSize, setNaturalSize] = useState<FrameSize | null>(null);
  const { size: layout, handleLayout: handleFrameLayout } = useMeasuredSize();

  const commentRef = useRef(comment);
  const controllerRef = useRef<PreviewController | null>(null);

  if (controllerRef.current === null) {
    controllerRef.current = createPreviewController({
      save: saveRecordingOnce,
      removeSource: removeFileQuietly,
      onStatusChange: setSaveStatus,
      onFailed: () => {
        Alert.alert('保存できませんでした', 'もう一度保存するか、破棄して撮り直してください。');
      },
      onDiscard: () => setDiscarded(true),
    });
  }

  const controller = controllerRef.current;
  const isSaving = saveStatus === 'saving';
  const leaveAction = resolvePreviewLeaveAction(saveStatus, sourceState === 'missing', discarded);

  usePreventRemove(leaveAction !== 'leave', () => {
    if (leaveAction === 'confirm') {
      setLeaveConfirmVisible(true);
    }
  });

  useEffect(() => {
    if (discarded) {
      navigation.goBack();
    }
  }, [discarded, navigation]);

  useEffect(() => {
    if (saveStatus === 'saved') {
      navigation.popTo('Home');
    }
  }, [navigation, saveStatus]);

  useEffect(() => {
    let active = true;

    void recordingSourceExists(params.uri).then(
      (exists) => {
        if (active) {
          setSourceState(exists ? 'present' : 'missing');
        }
      },
      () => {
        if (active) {
          setSourceState('present');
        }
      },
    );

    return () => {
      active = false;
    };
  }, [params.uri]);

  const handleChangeComment = useCallback((value: string) => {
    commentRef.current = value;
    setComment(value);
  }, []);

  const handleSave = useCallback(() => {
    void controller.save(buildSaveRecordingInput(params, commentRef.current));
  }, [controller, params]);

  const handleDiscard = useCallback(() => {
    setLeaveConfirmVisible(false);
    controller.discard(params.uri);
  }, [controller, params.uri]);

  const handleBack = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  const handleCancelLeave = useCallback(() => {
    setLeaveConfirmVisible(false);
  }, []);

  const handleConfirmSave = useCallback(() => {
    setLeaveConfirmVisible(false);
    handleSave();
  }, [handleSave]);

  const handleLoadStart = useCallback(() => {
    setPlaybackState('loading');
  }, []);

  const handleLoad = useCallback((event: OnLoadData | null | undefined) => {
    setNaturalSize(readFiniteSize(event?.naturalSize));
    setPlaybackState('ready');
  }, []);

  const handlePlaybackError = useCallback(() => {
    setPlaybackState('error');
  }, []);

  if (sourceState === 'missing') {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <HeaderBar title="プレビュー" onBack={() => navigation.goBack()} />
        <MessageCard
          variant="preview"
          title="動画が見つかりません"
          body="録画した動画ファイルが見つかりませんでした。撮影画面に戻って撮り直してください。"
        >
          <PrimaryButton label="撮影画面に戻る" onPress={() => navigation.goBack()} />
        </MessageCard>
      </View>
    );
  }

  const details = describePreviewClip(params);
  const textOverlaySettings = getTextOverlaySettings();
  const overlayComment = normalizeComment(comment);
  const frame = getContainedVideoFrame(layout, naturalSize);
  const overlayScale = getOverlayFrameScale(frame);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <HeaderBar title="プレビュー" onBack={isSaving ? undefined : handleBack} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.videoFrame}>
          <View style={styles.videoStage} onLayout={handleFrameLayout}>
            {sourceState !== 'present' ? (
              <ActivityIndicator size="large" color={neo.surface} />
            ) : playbackState === 'error' ? (
              <View style={styles.videoMessage}>
                <Text style={styles.overlayTitle}>動画を再生できません</Text>
                <Text style={styles.overlayText}>
                  ファイルは残っています。保存はできますが、再生内容は確認できません。
                </Text>
              </View>
            ) : (
              <>
                <Video
                  source={{ uri: params.uri }}
                  style={styles.video}
                  resizeMode="contain"
                  repeat
                  paused={!isFocused}
                  onLoadStart={handleLoadStart}
                  onLoad={handleLoad}
                  onError={handlePlaybackError}
                />
                {playbackState === 'ready' && overlayScale > 0 ? (
                  <View pointerEvents="none" style={styles.overlayHost}>
                    <View
                      style={[styles.overlayFrame, { width: frame.width, height: frame.height }]}
                    >
                      <TextOverlay
                        time={formatClipClock(params.startedAt)}
                        comment={overlayComment}
                        settings={textOverlaySettings}
                      />
                    </View>
                  </View>
                ) : null}
                {playbackState === 'loading' ? (
                  <View style={styles.videoOverlay}>
                    <ActivityIndicator size="small" color={neo.ink} />
                    <Text style={styles.overlayText}>動画を読み込んでいます</Text>
                  </View>
                ) : null}
              </>
            )}
          </View>
        </View>
        <View style={styles.detailCard}>
          {details.map((detail) => (
            <View key={detail.label} style={styles.detailRow}>
              <Text style={styles.detailLabel}>{detail.label}</Text>
              <Text style={styles.detailValue}>{detail.value}</Text>
            </View>
          ))}
        </View>
        <View style={styles.commentBlock}>
          <Text style={styles.commentLabel}>コメント</Text>
          <TextInput
            accessibilityLabel="クリップのコメント"
            style={styles.commentInput}
            value={comment}
            onChangeText={handleChangeComment}
            placeholder="コメント（任意）"
            placeholderTextColor={neo.inkMuted}
            maxLength={COMMENT_MAX_LENGTH}
            returnKeyType="done"
            editable={!isSaving}
          />
        </View>
        <View style={styles.actions}>
          <SecondaryButton
            label="破棄"
            onPress={handleDiscard}
            disabled={isSaving}
            style={styles.actionButton}
          />
          <PrimaryButton
            label="保存"
            onPress={handleSave}
            loading={isSaving}
            disabled={sourceState !== 'present' || saveStatus === 'saved'}
            style={styles.actionButton}
          />
        </View>
      </ScrollView>
      <PreviewLeaveConfirmModal
        visible={leaveConfirmVisible}
        onSave={handleConfirmSave}
        onDiscard={handleDiscard}
        onCancel={handleCancelLeave}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: neo.canvas,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 16,
  },
  videoFrame: {
    height: 280,
    backgroundColor: neo.ink,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_CARD,
    overflow: 'hidden',
  },
  videoStage: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  video: {
    width: '100%',
    height: '100%',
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
  videoMessage: {
    alignItems: 'center',
    gap: 8,
    padding: 20,
  },
  videoOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 20,
    backgroundColor: neo.surface,
  },
  overlayTitle: {
    fontSize: 17,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    textAlign: 'center',
  },
  overlayText: {
    fontSize: 14,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
    textAlign: 'center',
  },
  detailCard: {
    gap: 10,
    padding: 16,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_CARD,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  detailLabel: {
    fontSize: 14,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  detailValue: {
    flexShrink: 1,
    fontSize: 16,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  commentBlock: {
    gap: 8,
  },
  commentLabel: {
    fontSize: 14,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  commentInput: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    fontSize: 16,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  actionButton: {
    flex: 1,
  },
});
