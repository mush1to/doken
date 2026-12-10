import { useCallback, useState } from 'react';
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
import MessageSquare from 'lucide-react-native/icons/message-square';
import Play from 'lucide-react-native/icons/play';
import Timer from 'lucide-react-native/icons/timer';
import Trash2 from 'lucide-react-native/icons/trash-2';
import Volume2 from 'lucide-react-native/icons/volume-2';
import VolumeX from 'lucide-react-native/icons/volume-x';
import CommentModal from '../components/CommentModal';
import ConfirmModal from '../components/ConfirmModal';
import PreviewPlayer from '../components/dayDetail/PreviewPlayer';
import HeaderBar from '../components/ui/HeaderBar';
import IconButton from '../components/ui/IconButton';
import PrimaryButton from '../components/ui/PrimaryButton';
import SecondaryButton from '../components/ui/SecondaryButton';
import { loadDayDetail, formatClipClock, formatClipLength } from '../dayDetail/dayDetailClips';
import { useLoadStatus, type LoadStatus } from '../hooks/useLoadStatus';
import type { Recording } from '../db/daysRepository';
import { updateRecordingComment, updateRecordingMuted } from '../db/daysRepository';
import { DeleteWhileJobRunningError } from '../db/jobLock';
import { getTextOverlaySettings } from '../storage/settings';
import { RecordingRemovalError, removeRecording } from '../storage/recordings';
import { neo } from '../theme/colors';
import { SHADOW_CARD, SHADOW_STICKER } from '../theme/shadows';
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
}) => (
  <View style={styles.card}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${formatClipClock(clip.startedAt)} のクリップを再生`}
      onPress={onPlay}
      style={({ pressed }) => [styles.playArea, pressed && styles.cardPressed]}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.timeText}>{formatClipClock(clip.startedAt)}</Text>
        <View style={styles.lengthRow}>
          <Timer size={18} color={neo.ink} />
          <Text style={styles.lengthText}>{formatClipLength(clip.durationMs)}</Text>
        </View>
      </View>
      <Text
        numberOfLines={2}
        style={clip.comment.length > 0 ? styles.commentText : styles.commentPlaceholder}
      >
        {clip.comment.length > 0 ? clip.comment : 'コメントなし'}
      </Text>
      <View style={styles.cardFooter}>
        {clip.isMuted ? (
          <View style={styles.mutedBadge}>
            <Text style={styles.mutedBadgeText}>ミュート中</Text>
          </View>
        ) : (
          <View />
        )}
        <View style={styles.playHint}>
          <Play size={16} color={neo.ink} />
          <Text style={styles.playHintText}>再生</Text>
        </View>
      </View>
    </Pressable>
    <View style={styles.actions}>
      <SecondaryButton
        label="コメント"
        icon={MessageSquare}
        onPress={onEditComment}
        style={styles.actionButton}
        textStyle={styles.actionText}
      />
      <SecondaryButton
        label={clip.isMuted ? 'ミュート解除' : 'ミュート'}
        icon={clip.isMuted ? VolumeX : Volume2}
        onPress={onToggleMute}
        style={styles.actionButton}
        textStyle={styles.actionText}
      />
      <IconButton
        icon={Trash2}
        accessibilityLabel="クリップを削除"
        onPress={onDelete}
        size={20}
        style={styles.deleteButton}
      />
    </View>
  </View>
);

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
  const [commentTarget, setCommentTarget] = useState<Recording | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Recording | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const textOverlaySettings = getTextOverlaySettings();
  const playing = playerId === null ? null : clips.find((clip) => clip.id === playerId) ?? null;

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
      markReady();
    } catch {
      if (!isCurrentRequest(request)) {
        return;
      }

      markError();
    }
  }, [dayId, claimRequest, isCurrentRequest, markLoading, markReady, markError]);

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
    try {
      await updateRecordingMuted(dayId, clip.id, !clip.isMuted);
    } catch {
      Alert.alert('ミュートを変更できませんでした', RETRY_LATER_NOTICE);
    }

    await refresh();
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
      <HeaderBar title={formatDayLabel(dayId)} onBack={() => navigation.goBack()} />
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
    marginBottom: 22,
    padding: 16,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_CARD,
  },
  playArea: {
    gap: 10,
  },
  cardPressed: {
    transform: [{ translateX: 4 }, { translateY: 4 }],
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  timeText: {
    fontSize: 28,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  lengthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lengthText: {
    fontSize: 18,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
  },
  commentText: {
    fontSize: 16,
    lineHeight: 22,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  commentPlaceholder: {
    fontSize: 16,
    lineHeight: 22,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 2,
    borderTopColor: neo.ink,
  },
  mutedBadge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    backgroundColor: neo.lilac,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 3,
    boxShadow: SHADOW_STICKER,
  },
  mutedBadgeText: {
    fontSize: 12,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  playHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  playHintText: {
    fontSize: 14,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 2,
    borderTopColor: neo.ink,
  },
  actionButton: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 8,
  },
  actionText: {
    fontSize: 13,
  },
  deleteButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.coral,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_STICKER,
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
