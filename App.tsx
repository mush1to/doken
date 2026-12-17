import type { RootStackParamList } from './types/navigation';

import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import CameraScreen from './screens/CameraScreen';
import DayDetailScreen from './screens/DayDetailScreen';
import ExportScreen from './screens/ExportScreen';
import HomeScreen from './screens/HomeScreen';
import LicensesScreen from './screens/LicensesScreen';
import LicenseTextScreen from './screens/LicenseTextScreen';
import PreviewScreen from './screens/PreviewScreen';
import SettingsScreen from './screens/SettingsScreen';
import { useExportStartup } from './export/useExportStartup';
import { useNotificationScheduler } from './hooks/useNotificationScheduler';
import { neo } from './theme/colors';

const Stack = createNativeStackNavigator<RootStackParamList>();

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: neo.coral,
    background: neo.canvas,
    card: neo.canvas,
    text: neo.ink,
    border: neo.ink,
  },
};

export default function App() {
  useNotificationScheduler();
  useExportStartup();

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <NavigationContainer theme={navigationTheme}>
        <Stack.Navigator
          initialRouteName="Home"
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: neo.canvas },
          }}
        >
          <Stack.Screen name="Home" component={HomeScreen} />
          <Stack.Screen name="Camera" component={CameraScreen} />
          <Stack.Screen name="Preview" component={PreviewScreen} />
          <Stack.Screen name="DayDetail" component={DayDetailScreen} />
          <Stack.Screen name="Export" component={ExportScreen} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="Licenses" component={LicensesScreen} />
          <Stack.Screen name="LicenseText" component={LicenseTextScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
