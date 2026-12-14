import type { ThirdPartyLicense } from '../../licenses/thirdPartyLicenses';

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { neo } from '../../theme/colors';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../../theme/fonts';

type Props = {
  entry: ThirdPartyLicense;
  onPress?: () => void;
};

export function LicenseSummary({ entry }: { entry: ThirdPartyLicense }) {
  return (
    <View style={styles.summary}>
      <View style={styles.titleRow}>
        <Text style={styles.name}>{entry.name}</Text>
        {entry.version === null ? null : <Text style={styles.version}>{entry.version}</Text>}
      </View>
      {entry.license === null ? null : <Text style={styles.license}>{entry.license}</Text>}
      {entry.copyright === null ? null : <Text style={styles.detail}>{entry.copyright}</Text>}
      {entry.repository === null ? null : <Text style={styles.detail}>{entry.repository}</Text>}
    </View>
  );
}

export default function LicenseCard({ entry, onPress }: Props) {
  return (
    <Pressable
      accessibilityLabel={`${entry.name} のライセンス`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <LicenseSummary entry={entry} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  cardPressed: {
    opacity: 0.6,
  },
  summary: {
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: 8,
  },
  name: {
    flexShrink: 1,
    fontSize: 15,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  version: {
    fontSize: 13,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
  },
  license: {
    fontSize: 13,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  detail: {
    fontSize: 12,
    lineHeight: 18,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
});
