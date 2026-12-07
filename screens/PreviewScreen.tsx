import { StyleSheet, View } from 'react-native';
import HeaderBar from '../components/ui/HeaderBar';
import { neo } from '../theme/colors';
import type { ScreenProps } from '../types/navigation';

export default function PreviewScreen({ navigation }: ScreenProps<'Preview'>) {
  return (
    <View style={styles.container}>
      <HeaderBar title="プレビュー" onBack={() => navigation.goBack()} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: neo.canvas,
  },
});
