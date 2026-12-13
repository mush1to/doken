import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import Download from 'lucide-react-native/icons/download';
import MessageSquare from 'lucide-react-native/icons/message-square';
import Play from 'lucide-react-native/icons/play';
import Timer from 'lucide-react-native/icons/timer';
import Trash2 from 'lucide-react-native/icons/trash-2';
import Volume2 from 'lucide-react-native/icons/volume-2';
import VolumeX from 'lucide-react-native/icons/volume-x';
import CommentModal from '../components/CommentModal';
import ConfirmModal from '../components/ConfirmModal';
import PreviewPlayer from '../components/dayDetail/PreviewPlayer';
import HeaderAction from '../components/ui/HeaderAction';
import IconButton from '../components/ui/IconButton';
import PrimaryButton from '../components/ui/PrimaryButton';
import { loadDayDetail, formatClipClock, formatClipLength } from '../dayDetail/dayDetailClips';
import { useLoadStatus, type LoadStatus } from '../hooks/useLoadStatus';
import type { Recording } from '../db/daysRepository';
import { updateRecordingComment, updateRecordingMuted } from '../db/daysRepository';
import { DeleteWhileJobRunningError } from '../db/jobLock';
import { getTextOverlaySettings } from '../storage/settings';
import { RecordingRemovalError, removeRecording } from '../storage/recordings';
import { neo } from '../theme/colors';
import { SHADOW_CARD } from '../theme/shadows';
import type { ScreenProps } from '../types/navigation';
import { formatDayLabel } from '../utils/dayLabel';
import { EXPORT_EMPTY_DAY_NOTICE } from '../export/exportCopy';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../theme/fonts';
import { RETRY_LATER_NOTICE } from '../utils/notices';

const ClipCard = ({
  clip,
  onPlay,
  onEditComment,
  onToggleMute,
  onDelete,
}: {
  clip: Recording;
  onPlay: () => void;
  onEditComment: () => void;
  onToggleMute: () => void;
  onDelete: () => void;
}) => {
  const time = formatClipClock(clip.startedAt);

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${time} のクリップを再生`}
        onPress={onPlay}
        style={({ pressed }) => [styles.info, pressed && styles.infoPressed]}
      >
        <View style={styles.timeRow}>
          <Timer size={16} color={neo.ink} />
          <Text style={styles.timeText}>{time}</Text>
        </View>
        {clip.comment.length > 0 ? (
          <Text numberOfLines={2} style={styles.commentText}>
            {clip.comment}
          </Text>
        ) : null}
        <Text style={styles.lengthText}>録画時間: {formatClipLength(clip.durationMs)}</Text>
      </Pressable>
      <View style={styles.actions}>
        <IconButton
          icon={Play}
          accessibilityLabel="再生"
          onPress={onPlay}
          size={24}
          style={[styles.actionButton, styles.framedAction]}
        />
        <IconButton
          icon={MessageSquare}
          accessibilityLabel="コメント"
          onPress={onEditComment}
          size={23}
          style={[styles.actionButton, styles.framedAction]}
        />
        <IconButton
          icon={clip.isMuted ? VolumeX : Volume2}
          accessibilityLabel={clip.isMuted ? 'ミュート解除' : 'ミュート'}
          onPress={onToggleMute}
          size={24}
          style={[styles.actionButton, styles.framedAction]}
        />
        <IconButton
          icon={Trash2}
          accessibilityLabel="クリップを削除"
          onPress={onDelete}
          size={24}
          style={[styles.actionButton, styles.deleteButton]}
        />
      </View>
    </View>
  );
};

const LoadState = ({
  status,
  dayExists,
  onRetry,
  onBackToList,
}: {
  status: LoadStatus;
  dayExists: boolean;
  onRetry: () => void;
  onBackToList: () => void;
}) => {
  if (status === 'loading') {
    return (
      <View style={styles.stateBox} accessibilityLabel="読込中">
        <ActivityIndicator size="small" color={neo.ink} />
        <Text style={styles.stateText}>読み込み中</Text>
      </View>
    );
  }

  if (status === 'error') {
    return (
      <View style={styles.stateBox} accessibilityLabel="読込失敗">
        <Text style={styles.stateText}>読み込みに失敗しました</Text>
        <Text style={styles.stateBody}>{RETRY_LATER_NOTICE}</Text>
        <PrimaryButton label="再試行" onPress={onRetry} style={styles.stateButton} />
      </View>
    );
  }

  if (!dayExists) {
    return (
      <View style={styles.stateBox} accessibilityLabel="日付なし">
        <Text style={styles.stateText}>日付カードがありません</Text>
        <Text style={styles.stateBody}>この日付は一覧にありません。</Text>
        <PrimaryButton label="一覧へ戻る" onPress={onBackToList} style={styles.stateButton} />
      </View>
    );
  }

  return (
    <View style={styles.stateBox} accessibilityLabel="録画なし">
      <Text style={styles.stateText}>{EXPORT_EMPTY_DAY_NOTICE}</Text>
    </View>
  );
};

const isJobRunningFailure = (error: unknown): boolean =>
  error instanceof DeleteWhileJobRunningError ||
  (error instanceof RecordingRemovalError && error.cause instanceof DeleteWhileJobRunningError);

export default function DayDetailScreen({ navigation, route }: ScreenProps<'DayDetail'>) {
  const { dayId } = route.params;
  const insets = useSafeAreaInsets();
  const { status, claimRequest, isCurrentRequest, markLoading, markReady, markError } =
    useLoadStatus();
  const [dayExists, setDayExists] = useState(true);
  const [clips, setClips] = useState<Recording[]>([]);
  const [hasExportableClips, setHasExportableClips] = useState(true);
  const [commentTarget, setCommentTarget] = useState<Recording | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Recording | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const mutingRef = useRef<Set<string>>(new Set());
  const textOverlaySettings = getTextOverlaySettings();
  const playing = playerId === null ? null : clips.find((clip) => clip.id === playerId) ?? null;
  const exportDisabled = status === 'ready' && !hasExportableClips;

  const refresh = useCallback(async () => {
    const request = claimRequest();
    markLoading();

    try {
      const data = await loadDayDetail(dayId);

      if (!isCurrentRequest(request)) {
        return;
      }

      setDayExists(data.dayExists);
      setClips(data.clips);
      setHasExportableClips(data.hasExportableClips);
      markReady();
    } catch {
      if (!isCurrentRequest(request)) {
        return;
      }

      markError();
    }
  }, [dayId, claimRequest, isCurrentRequest, markLoading, markReady, markError]);

  const applyClipMute = useCallback((recordingId: string, isMuted: boolean) => {
    setClips((current) =>
      current.map((clip) => (clip.id === recordingId ? { ...clip, isMuted } : clip)),
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const handleSubmitComment = async (comment: string) => {
    const target = commentTarget;
    setCommentTarget(null);

    if (target === null) {
      return;
    }

    try {
      await updateRecordingComment(dayId, target.id, comment);
    } catch {
      Alert.alert('コメントを保存できませんでした', RETRY_LATER_NOTICE);
    }

    await refresh();
  };

  const handleToggleMute = async (clip: Recording) => {
    if (mutingRef.current.has(clip.id)) {
      return;
    }

    mutingRef.current.add(clip.id);

    const nextMuted = !clip.isMuted;

    applyClipMute(clip.id, nextMuted);

    try {
      await updateRecordingMuted(dayId, clip.id, nextMuted);
    } catch {
      applyClipMute(clip.id, clip.isMuted);
      Alert.alert('ミュートを変更できませんでした', RETRY_LATER_NOTICE);
    } finally {
      mutingRef.current.delete(clip.id);
    }
  };

  const handleConfirmDelete = async () => {
    const target = deleteTarget;

    if (target === null || deleting) {
      return;
    }

    setDeleting(true);

    try {
      await removeRecording(dayId, target.id);
    } catch (error) {
      if (isJobRunningFailure(error)) {
        Alert.alert('処理中は削除できません', '処理が終わってからもう一度お試しください。');
      } else if (error instanceof RecordingRemovalError && error.stage === 'files') {
        Alert.alert(
          '録画ファイルを削除できませんでした',
          'クリップは削除しましたが、録画ファイルが残っています。',
        );
      } else {
        Alert.alert('クリップを削除できませんでした', RETRY_LATER_NOTICE);
      }
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
      await refresh();
    }
  };

  if (playing !== null) {
    return (
      <PreviewPlayer
        clip={playing}
        settings={textOverlaySettings}
        onClose={() => setPlayerId(null)}
      />
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={[styles.header, { paddingTop: 20 + insets.top }]}>
        <View style={styles.headerRow}>
          <HeaderAction
            icon={ChevronLeft}
            tint={neo.surface}
            accessibilityLabel="戻る"
            onPress={() => navigation.goBack()}
          />
          <Text numberOfLines={1} style={styles.headerTitle}>
            {formatDayLabel(dayId)}
          </Text>
          <HeaderAction
            icon={Download}
            tint={neo.sun}
            accessibilityLabel="書き出しを開く"
            disabled={exportDisabled}
            onPress={() => navigation.navigate('Export', { dayId })}
          />
        </View>
        <View style={styles.headerRule} />
      </View>
      <FlatList
        data={status === 'ready' && dayExists ? clips : []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ClipCard
            clip={item}
            onPlay={() => setPlayerId(item.id)}
            onEditComment={() => setCommentTarget(item)}
            onToggleMute={() => void handleToggleMute(item)}
            onDelete={() => setDeleteTarget(item)}
          />
        )}
        ListEmptyComponent={
          <LoadState
            status={status}
            dayExists={dayExists}
            onRetry={() => void refresh()}
            onBackToList={() => navigation.popTo('Home')}
          />
        }
        contentContainerStyle={[styles.listContent, { paddingBottom: 32 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      />
      <CommentModal
        visible={commentTarget !== null}
        initialComment={commentTarget?.comment ?? ''}
        onSubmit={(comment) => void handleSubmitComment(comment)}
        onCancel={() => setCommentTarget(null)}
      />
      <ConfirmModal
        visible={deleteTarget !== null}
        title="クリップを削除しますか？"
        message={
          deleteTarget === null
            ? ''
            : `${formatClipClock(deleteTarget.startedAt)} のクリップを削除します。この操作は取り消せません。`
        }
        confirmLabel="削除"
        confirmTone="danger"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: neo.canvas,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    padding: 16,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_CARD,
  },
  info: {
    flex: 1,
  },
  infoPressed: {
    opacity: 0.6,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  timeText: {
    fontSize: 16,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  commentText: {
    marginTop: 2,
    fontSize: 13,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  lengthText: {
    marginTop: 4,
    fontSize: 12,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginLeft: 8,
  },
  actionButton: {
    padding: 6,
  },
  framedAction: {
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  deleteButton: {
    backgroundColor: neo.coral,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    backgroundColor: neo.canvas,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    textAlign: 'center',
  },
  headerRule: {
    height: 3,
    marginTop: 18,
    backgroundColor: neo.ink,
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 32,
  },
  stateText: {
    fontSize: 16,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    textAlign: 'center',
  },
  stateBody: {
    fontSize: 14,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
    textAlign: 'center',
  },
  stateButton: {
    minWidth: 160,
  },
});
