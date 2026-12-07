import {
  FlatList,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PhosphorIcon from '../icons/PhosphorIcon';
import { neo } from '../theme/colors';

const HOURS = Array.from({ length: 24 }, (_, index) => index);
const HOUR_ROWS = [0, 6, 12, 18].map((start) => HOURS.slice(start, start + 6));
const DAYS = [{ id: 'today' }];

const SHADOW_BUTTON = `4px 4px 0px 0px ${neo.ink}`;
const SHADOW_STICKER = `2px 2px 0px 0px ${neo.ink}`;
const SHADOW_PRESSED = `0px 0px 0px 0px ${neo.ink}`;

const getDayDisplayLabel = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}/${month}/${day}（今日）`;
};

const HourTile = ({ hour, current }: { hour: number; current: boolean }) => (
  <View style={[styles.hourTile, current && styles.hourTileCurrent]}>
    <Text style={styles.hourTileText}>{String(hour).padStart(2, '0')}</Text>
  </View>
);

const HeaderAction = ({
  name,
  tint,
  accessibilityLabel,
}: {
  name: 'calendar-blank' | 'gear' | null;
  tint: string;
  accessibilityLabel: string;
}) => (
  <Pressable
    accessibilityLabel={accessibilityLabel}
    accessibilityRole="button"
    style={({ pressed }) => [
      styles.headerActionButton,
      { backgroundColor: tint },
      pressed && styles.buttonPressed,
    ]}
  >
    {name ? (
      <PhosphorIcon name={name} size={24} color={neo.ink} />
    ) : (
      <View style={styles.plusMark}>
        <View style={styles.plusBarHorizontal} />
        <View style={styles.plusBarVertical} />
      </View>
    )}
  </Pressable>
);

const DayCard = () => {
  const now = new Date();
  const dateLabel = getDayDisplayLabel(now);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={dateLabel}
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
                current={hour === now.getHours()}
              />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.cardFooter}>
        <View style={styles.footerItem}>
          <PhosphorIcon name="film-strip" size={18} color={neo.ink} />
          <Text style={styles.footerText} numberOfLines={1}>
            0 clips
          </Text>
        </View>
        <View style={styles.footerItem}>
          <PhosphorIcon name="timer" size={18} color={neo.ink} />
          <Text style={styles.footerValue} numberOfLines={1}>
            00:00
          </Text>
        </View>
      </View>
    </Pressable>
  );
};

export default function HomeScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={[styles.header, { paddingTop: 20 + insets.top }]}>
        <View style={styles.headerTopRow}>
          <Text style={styles.headerTitle}>doken</Text>
          <View style={styles.headerActions}>
            <HeaderAction
              name={null}
              tint={neo.sun}
              accessibilityLabel="日付カードを追加"
            />
            <HeaderAction
              name="calendar-blank"
              tint={neo.mint}
              accessibilityLabel="日付を選ぶ"
            />
            <HeaderAction
              name="gear"
              tint={neo.lilac}
              accessibilityLabel="設定を開く"
            />
          </View>
        </View>
        <View style={styles.headerRule} />
      </View>
      <FlatList
        data={DAYS}
        keyExtractor={(item) => item.id}
        renderItem={() => <DayCard />}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
      <Pressable
        accessibilityLabel="撮影する"
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.fab,
          { bottom: 32 + insets.bottom },
          pressed && styles.fabPressed,
        ]}
      >
        <PhosphorIcon name="camera" size={28} color={neo.ink} />
      </Pressable>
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
  plusMark: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusBarHorizontal: {
    position: 'absolute',
    width: 20,
    height: 4,
    backgroundColor: neo.ink,
  },
  plusBarVertical: {
    position: 'absolute',
    width: 4,
    height: 20,
    backgroundColor: neo.ink,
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
