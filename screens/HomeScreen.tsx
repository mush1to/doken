import { useCallback, useRef, useState } from 'react';
import {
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
import Calendar from 'lucide-react-native/icons/calendar';
import Camera from 'lucide-react-native/icons/camera';
import Film from 'lucide-react-native/icons/film';
import Plus from 'lucide-react-native/icons/plus';
import Settings from 'lucide-react-native/icons/settings';
import Timer from 'lucide-react-native/icons/timer';
import type { LucideIcon } from 'lucide-react-native';
import { enterCamera, type CameraEntryFailure } from '../camera/cameraEntry';
import ConfirmModal from '../components/ConfirmModal';
import DateSheet from '../components/DateSheet';
import { getLocalDayId } from '../db/dates';
import type { DaySummary } from '../db/daysRepository';
import { ensureDay } from '../db/daysRepository';
import { formatTotalDuration, loadHomeDays } from '../home/homeDays';
import {
  getCapturePermissionStatuses,
  requestCapturePermissionStatuses,
} from '../permissions';
import { neo } from '../theme/colors';
import type { ScreenProps } from '../types/navigation';

const HOURS = Array.from({ length: 24 }, (_, index) => index);
const HOUR_ROWS = [0, 6, 12, 18].map((start) => HOURS.slice(start, start + 6));

const formatDate = (dayId: string) => {
  const [year, month, day] = dayId.split('-');
  return `${year}/${month}/${day}`;
};

const buildDateOptions = () =>
  [0, 1, 2].map((offset) => {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    const id = getLocalDayId(date);
    const label = formatDate(id);
    return { id, label: offset === 0 ? `${label}（今日）` : label };
  });

const SHADOW_BUTTON = `4px 4px 0px 0px ${neo.ink}`;
const SHADOW_STICKER = `2px 2px 0px 0px ${neo.ink}`;
const SHADOW_PRESSED = `0px 0px 0px 0px ${neo.ink}`;

const getDayDisplayLabel = (dayId: string, isToday: boolean) =>
  isToday ? `${formatDate(dayId)}（今日）` : formatDate(dayId);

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
  summary,
  recordedHours,
  isToday,
  currentHour,
  onPress,
}: {
  day: { id: string };
  summary: DaySummary | undefined;
  recordedHours: number[];
  isToday: boolean;
  currentHour: number;
  onPress: () => void;
}) => {
  const dateLabel = getDayDisplayLabel(day.id, isToday);
  const recordedHourSet = new Set(recordedHours);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={dateLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.dateText}>{dateLabel}</Text>
        <View style={[styles.badge, styles.badgeInProgress]}>
          <Text style={styles.badgeText}>撮影中</Text>
        </View>
      </View>
      <View style={styles.hourGrid}>
        {HOUR_ROWS.map((row) => (
          <View key={row[0]} style={styles.hourRow}>
            {row.map((hour) => (
              <HourTile
                key={hour}
                hour={hour}
                current={isToday && hour === currentHour}
                recorded={isToday && recordedHourSet.has(hour)}
              />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.cardFooter}>
        <View style={styles.footerItem}>
          <Film size={18} color={neo.ink} />
          <Text style={styles.footerText} numberOfLines={1}>
            {summary?.recordingCount ?? 0} clips
          </Text>
        </View>
        <View style={styles.footerItem}>
          <Timer size={18} color={neo.ink} />
          <Text style={styles.footerValue} numberOfLines={1}>
            {formatTotalDuration(summary?.totalDurationMs ?? 0)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
};

export default function HomeScreen({ navigation }: ScreenProps<'Home'>) {
  const insets = useSafeAreaInsets();
  const [days, setDays] = useState(() => [{ id: getLocalDayId(new Date()) }]);
  const [summaries, setSummaries] = useState<DaySummary[]>([]);
  const [recordedHours, setRecordedHours] = useState<number[]>([]);
  const [addDayVisible, setAddDayVisible] = useState(false);
  const [dateSheetVisible, setDateSheetVisible] = useState(false);
  const openingCameraRef = useRef(false);
  const todayId = getLocalDayId(new Date());
  const currentHour = new Date().getHours();
  const dateOptions = buildDateOptions();

  useFocusEffect(
    useCallback(() => {
      let active = true;

      void loadHomeDays(getLocalDayId(new Date())).then(
        (data) => {
          if (!active) {
            return;
          }

          setSummaries(data.summaries);
          setRecordedHours(data.recordedHours);
        },
        () => undefined,
      );

      return () => {
        active = false;
      };
    }, []),
  );

  const handleConfirmAddDay = () => {
    setAddDayVisible(false);
    const confirmedTodayId = getLocalDayId(new Date());
    setDays((current) =>
      current.some((day) => day.id === confirmedTodayId)
        ? current
        : [...current, { id: confirmedTodayId }],
    );
  };

  const handleSelectDate = (dayId: string) => {
    setDateSheetVisible(false);
    navigation.navigate('DayDetail', { dayId });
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
        now: () => new Date(),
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
              icon={Plus}
              tint={neo.sun}
              accessibilityLabel="日付カードを追加"
              onPress={() => setAddDayVisible(true)}
            />
            <HeaderAction
              icon={Calendar}
              tint={neo.mint}
              accessibilityLabel="日付を選ぶ"
              onPress={() => setDateSheetVisible(true)}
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
        data={days}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <DayCard
            day={item}
            summary={summaries.find((summary) => summary.id === item.id)}
            recordedHours={item.id === todayId ? recordedHours : []}
            isToday={item.id === todayId}
            currentHour={currentHour}
            onPress={() => navigation.navigate('DayDetail', { dayId: item.id })}
          />
        )}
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
        onConfirm={handleConfirmAddDay}
      />
      <DateSheet
        visible={dateSheetVisible}
        dates={dateOptions}
        onSelect={handleSelectDate}
        onClose={() => setDateSheetVisible(false)}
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
