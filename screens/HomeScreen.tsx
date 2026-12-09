import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Camera from 'lucide-react-native/icons/camera';
import Download from 'lucide-react-native/icons/download';
import Film from 'lucide-react-native/icons/film';
import Plus from 'lucide-react-native/icons/plus';
import Settings from 'lucide-react-native/icons/settings';
import Timer from 'lucide-react-native/icons/timer';
import type { LucideIcon } from 'lucide-react-native';
import { enterCamera, type CameraEntryFailure } from '../camera/cameraEntry';
import ConfirmModal from '../components/ConfirmModal';
import PrimaryButton from '../components/ui/PrimaryButton';
import { getLocalDayId, getLocalHour } from '../db/dates';
import { ensureDay } from '../db/daysRepository';
import type { HomeDay } from '../home/homeDays';
import { formatTotalDuration, loadHomeDays } from '../home/homeDays';
import {
  getCapturePermissionStatuses,
  requestCapturePermissionStatuses,
} from '../permissions';
import { DayRemovalError, removeDay } from '../storage/recordings';
import { neo } from '../theme/colors';
import type { ScreenProps } from '../types/navigation';
import { formatDayLabel } from '../utils/dayLabel';

type LoadStatus = 'loading' | 'ready' | 'error';

const HOURS = Array.from({ length: 24 }, (_, index) => index);
const HOUR_ROWS = [0, 6, 12, 18].map((start) => HOURS.slice(start, start + 6));

const readLocalNow = () => new Date();

const toLocalClock = (now: Date) => ({
  todayId: getLocalDayId(now),
  currentHour: getLocalHour(now),
});

const SHADOW_BUTTON = `4px 4px 0px 0px ${neo.ink}`;
const SHADOW_STICKER = `2px 2px 0px 0px ${neo.ink}`;
const SHADOW_PRESSED = `0px 0px 0px 0px ${neo.ink}`;

const getDayDisplayLabel = (dayId: string, isToday: boolean) =>
  isToday ? `${formatDayLabel(dayId)}（今日）` : formatDayLabel(dayId);

const HourTile = ({
  hour,
  current,
  recorded,
}: {
  hour: number;
  current: boolean;
  recorded: boolean;
}) => (
  <View
    style={[
      styles.hourTile,
      recorded && styles.hourTileRecorded,
      current && styles.hourTileCurrent,
    ]}
  >
    <Text style={styles.hourTileText}>{String(hour).padStart(2, '0')}</Text>
  </View>
);

const HeaderAction = ({
  icon: Icon,
  tint,
  accessibilityLabel,
  onPress,
}: {
  icon: LucideIcon;
  tint: string;
  accessibilityLabel: string;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityLabel={accessibilityLabel}
    accessibilityRole="button"
    onPress={onPress}
    style={({ pressed }) => [
      styles.headerActionButton,
      { backgroundColor: tint },
      pressed && styles.buttonPressed,
    ]}
  >
    <Icon size={24} color={neo.ink} />
  </Pressable>
);

const DayCard = ({
  day,
  recordedHours,
  isToday,
  currentHour,
  onPress,
  onDelete,
}: {
  day: HomeDay;
  recordedHours: number[];
  isToday: boolean;
  currentHour: number;
  onPress: () => void;
  onDelete?: () => void;
}) => {
  const dateLabel = getDayDisplayLabel(day.id, isToday);
  const recordedHourSet = new Set(recordedHours);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={dateLabel}
      accessibilityActions={onDelete ? [{ name: 'delete', label: '削除' }] : undefined}
      onAccessibilityAction={
        onDelete
          ? (event) => {
              if (event.nativeEvent.actionName === 'delete') {
                onDelete();
              }
            }
          : undefined
      }
      onPress={onPress}
      onLongPress={onDelete}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.dateText}>{dateLabel}</Text>
        <View
          style={[
            styles.badge,
            isToday ? styles.badgeInProgress : styles.badgeCompleted,
          ]}
        >
          <Text style={styles.badgeText}>{isToday ? '撮影中' : '完了'}</Text>
        </View>
      </View>
      {isToday ? (
        <View style={styles.hourGrid}>
          {HOUR_ROWS.map((row) => (
            <View key={row[0]} style={styles.hourRow}>
              {row.map((hour) => (
                <HourTile
                  key={hour}
                  hour={hour}
                  current={hour === currentHour}
                  recorded={recordedHourSet.has(hour)}
                />
              ))}
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.cardFooter}>
        <View style={styles.footerItem}>
          <Film size={18} color={neo.ink} />
          <Text style={styles.footerText} numberOfLines={1}>
            {day.summary?.recordingCount ?? 0} clips
          </Text>
        </View>
        <View style={styles.footerItem}>
          <Timer size={18} color={neo.ink} />
          <Text style={styles.footerValue} numberOfLines={1}>
            {formatTotalDuration(day.summary?.totalDurationMs ?? 0)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
};

const LoadState = ({
  status,
  onRetry,
}: {
  status: LoadStatus;
  onRetry: () => void;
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
        <PrimaryButton label="再試行" onPress={onRetry} style={styles.retryButton} />
      </View>
    );
  }

  return null;
};

export default function HomeScreen({ navigation }: ScreenProps<'Home'>) {
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [days, setDays] = useState<HomeDay[]>([]);
  const [recordedHours, setRecordedHours] = useState<number[]>([]);
  const [clock, setClock] = useState(() => toLocalClock(readLocalNow()));
  const [addDayVisible, setAddDayVisible] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HomeDay | null>(null);
  const [deleting, setDeleting] = useState(false);
  const openingCameraRef = useRef(false);
  const requestRef = useRef(0);
  const { todayId, currentHour } = clock;
  const hasRecordings = days.some((day) => (day.summary?.recordingCount ?? 0) > 0);

  const refresh = useCallback(async () => {
    const request = requestRef.current + 1;
    const nextClock = toLocalClock(readLocalNow());
    requestRef.current = request;
    setStatus('loading');

    try {
      const data = await loadHomeDays(nextClock.todayId);

      if (requestRef.current !== request) {
        return;
      }

      setClock(nextClock);
      setDays(data.days);
      setRecordedHours(data.recordedHours);
      setStatus('ready');
    } catch {
      if (requestRef.current !== request) {
        return;
      }

      setStatus('error');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const handleConfirmAddDay = async () => {
    setAddDayVisible(false);

    try {
      await ensureDay(getLocalDayId(readLocalNow()));
    } catch {
      setStatus('error');
      return;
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
      await removeDay(target.id);
    } catch (error) {
      if (error instanceof DayRemovalError && error.stage === 'files') {
        Alert.alert(
          '録画ファイルを削除できませんでした',
          '日付カードは削除しましたが、一部の録画ファイルが残っています。',
        );
      } else {
        Alert.alert(
          '日付カードを削除できませんでした',
          '時間をおいてもう一度お試しください。',
        );
      }
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
      await refresh();
    }
  };

  const showCaptureGuidance = (failure: CameraEntryFailure) => {
    if (failure === 'blocked') {
      Alert.alert(
        'カメラとマイクを許可してください',
        '端末の設定で doken のカメラとマイクへのアクセスを許可してください。',
        [
          { text: 'キャンセル', style: 'cancel' },
          { text: '設定を開く', onPress: () => void Linking.openSettings() },
        ],
      );

      return;
    }

    if (failure === 'unavailable') {
      Alert.alert(
        'この端末では撮影できません',
        'カメラまたはマイクを利用できないため、撮影画面を開けません。',
      );

      return;
    }

    Alert.alert(
      'カメラとマイクの許可が必要です',
      '撮影にはカメラとマイクの両方へのアクセスが必要です。',
      [
        { text: 'キャンセル', style: 'cancel' },
        { text: '許可する', onPress: () => void handleOpenCamera() },
      ],
    );
  };

  const handleOpenCamera = async () => {
    if (openingCameraRef.current) {
      return;
    }

    openingCameraRef.current = true;

    try {
      const outcome = await enterCamera({
        readPermissions: getCapturePermissionStatuses,
        requestPermissions: requestCapturePermissionStatuses,
        ensureDay,
        navigateToCamera: () => navigation.navigate('Camera'),
        now: () => readLocalNow(),
      });

      if (outcome !== 'entered' && outcome !== 'dayFailed') {
        showCaptureGuidance(outcome);
      }
    } finally {
      openingCameraRef.current = false;
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={[styles.header, { paddingTop: 20 + insets.top }]}>
        <View style={styles.headerTopRow}>
          <Text style={styles.headerTitle}>doken</Text>
          <View style={styles.headerActions}>
            <HeaderAction
              icon={Download}
              tint={neo.mint}
              accessibilityLabel="書き出しを開く"
              onPress={() => navigation.navigate('Export')}
            />
            <HeaderAction
              icon={Plus}
              tint={neo.sun}
              accessibilityLabel="日付カードを追加"
              onPress={() => setAddDayVisible(true)}
            />
            <HeaderAction
              icon={Settings}
              tint={neo.lilac}
              accessibilityLabel="設定を開く"
              onPress={() => navigation.navigate('Settings')}
            />
          </View>
        </View>
        <View style={styles.headerRule} />
      </View>
      <FlatList
        data={status === 'ready' ? days : []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <DayCard
            day={item}
            recordedHours={item.id === todayId ? recordedHours : []}
            isToday={item.id === todayId}
            currentHour={currentHour}
            onPress={() => navigation.navigate('DayDetail', { dayId: item.id })}
            onDelete={
              item.summary === undefined ? undefined : () => setDeleteTarget(item)
            }
          />
        )}
        ListHeaderComponent={
          status === 'ready' && !hasRecordings ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>まだ録画がありません</Text>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <LoadState status={status} onRetry={() => void refresh()} />
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
      <Pressable
        accessibilityLabel="撮影する"
        accessibilityRole="button"
        onPress={() => void handleOpenCamera()}
        style={({ pressed }) => [
          styles.fab,
          { bottom: 32 + insets.bottom },
          pressed && styles.fabPressed,
        ]}
      >
        <Camera size={28} color={neo.ink} />
      </Pressable>
      <ConfirmModal
        visible={addDayVisible}
        title="日付カードを追加しますか？"
        message="今日の日付カードを一覧に追加します。"
        confirmLabel="追加"
        onCancel={() => setAddDayVisible(false)}
        onConfirm={() => void handleConfirmAddDay()}
      />
      <ConfirmModal
        visible={deleteTarget !== null}
        title="日付カードを削除しますか？"
        message={
          deleteTarget === null
            ? ''
            : `${formatDayLabel(deleteTarget.id)} の日付カードと録画 ${
                deleteTarget.summary?.recordingCount ?? 0
              }件を削除します。この操作は取り消せません。`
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
  header: {
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: 42,
    lineHeight: 48,
    color: neo.ink,
    letterSpacing: -1.5,
    fontFamily: 'FORMUDPGothic-Bold',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerActionButton: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_BUTTON,
  },
  headerRule: {
    height: 3,
    marginTop: 18,
    backgroundColor: neo.ink,
  },
  buttonPressed: {
    transform: [{ translateX: 4 }, { translateY: 4 }],
    boxShadow: SHADOW_PRESSED,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 120,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 22,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  emptyText: {
    fontSize: 15,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
  },
  card: {
    backgroundColor: neo.sun,
    borderRadius: 4,
    borderWidth: 3,
    borderColor: neo.ink,
    padding: 16,
    marginBottom: 22,
  },
  cardPressed: {
    transform: [{ translateX: 4 }, { translateY: 4 }],
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  dateText: {
    fontSize: 21,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
  },
  badge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 3,
    boxShadow: SHADOW_STICKER,
  },
  badgeInProgress: {
    backgroundColor: neo.coral,
    transform: [{ rotate: '3deg' }],
  },
  badgeCompleted: {
    backgroundColor: neo.mint,
  },
  badgeText: {
    fontSize: 12,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
  },
  hourGrid: {
    gap: 8,
    marginBottom: 16,
  },
  hourRow: {
    flexDirection: 'row',
    gap: 8,
  },
  hourTile: {
    flex: 1,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 2,
    backgroundColor: neo.surface,
  },
  hourTileRecorded: {
    backgroundColor: neo.surfaceMuted,
  },
  hourTileCurrent: {
    backgroundColor: neo.coral,
    borderWidth: 3,
  },
  hourTileText: {
    fontSize: 13,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 2,
    borderTopColor: neo.ink,
  },
  footerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerText: {
    fontSize: 15,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
  },
  footerValue: {
    fontSize: 21,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 32,
  },
  stateText: {
    fontSize: 15,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
    textAlign: 'center',
  },
  retryButton: {
    minWidth: 160,
  },
  fab: {
    position: 'absolute',
    right: 24,
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: neo.coral,
    borderWidth: 3,
    borderColor: neo.ink,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fabPressed: {
    transform: [{ translateX: 6 }, { translateY: 6 }],
  },
});
