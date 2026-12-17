import { FlatList, StatusBar, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LicenseCard from '../components/licenses/LicenseCard';
import HeaderBar from '../components/ui/HeaderBar';
import { THIRD_PARTY_LICENSES } from '../licenses/thirdPartyLicenses';
import { neo } from '../theme/colors';
import type { ScreenProps } from '../types/navigation';

export default function LicensesScreen({ navigation }: ScreenProps<'Licenses'>) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <HeaderBar variant="page" title="ライセンス" onBack={() => navigation.goBack()} />
      <FlatList
        data={THIRD_PARTY_LICENSES}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <LicenseCard
            entry={item}
            onPress={() => navigation.navigate('LicenseText', { id: item.id })}
          />
        )}
        contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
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
    gap: 12,
  },
});
