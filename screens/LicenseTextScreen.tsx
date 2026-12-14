import { ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LicenseSummary } from '../components/licenses/LicenseCard';
import HeaderBar from '../components/ui/HeaderBar';
import { findThirdPartyLicense, readLicenseText } from '../licenses/thirdPartyLicenses';
import { neo } from '../theme/colors';
import { FORM_UDP_GOTHIC_REGULAR } from '../theme/fonts';
import type { ScreenProps } from '../types/navigation';

export default function LicenseTextScreen({ navigation, route }: ScreenProps<'LicenseText'>) {
  const insets = useSafeAreaInsets();
  const entry = findThirdPartyLicense(route.params.id);
  const text = entry === null ? null : readLicenseText(entry);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <HeaderBar
        variant="page"
        title={entry?.name ?? 'ライセンス'}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        {entry === null ? null : <LicenseSummary entry={entry} />}
        {entry === null
          ? null
          : entry.licenseUrls.map((url) => (
              <Text key={url} selectable style={styles.url}>
                {url}
              </Text>
            ))}
        {text === null ? null : (
          <Text selectable style={styles.text}>
            {text}
          </Text>
        )}
      </ScrollView>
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
  url: {
    fontSize: 12,
    lineHeight: 18,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  text: {
    fontSize: 12,
    lineHeight: 18,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
});
