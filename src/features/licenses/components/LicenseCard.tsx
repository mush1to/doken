import type { ThirdPartyLicense } from '../thirdPartyLicenses';

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { neo } from '../../../shared/theme/colors';
import { FORM_UDP_GOTHIC_BOLD } from '../../../shared/theme/fonts';
import {
  CAPTION_TEXT_STYLE,
  FRAME_BORDER_STYLE,
  PRESSED_STYLE,
} from '../../../shared/theme/styles';

type Props = {
  entry: ThirdPartyLicense;
  onPress?: () => void;
};

export function LicenseSummary({ entry }: { entry: ThirdPartyLicense }) {
  return (
    <View style={styles.summary}>
      <View style={styles.titleRow}>
        <Text style={styles.name}>{entry.name}</Text>
        <Text style={styles.version}>{entry.version}</Text>
      </View>
      <Text style={styles.license}>{entry.license}</Text>
      {entry.copyright === null ? null : <Text style={styles.detail}>{entry.copyright}</Text>}
      <Text style={styles.detail}>{entry.repository}</Text>
    </View>
  );
}

export default function LicenseCard({ entry, onPress }: Props) {
  return (
    <Pressable
      accessibilityLabel={`${entry.name} のライセンス`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && PRESSED_STYLE]}
    >
      <LicenseSummary entry={entry} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    backgroundColor: neo.surface,
    ...FRAME_BORDER_STYLE,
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
    ...CAPTION_TEXT_STYLE,
  },
});
