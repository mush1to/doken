import type { RootStackParamList } from './shared/types/navigation';

import {
  DefaultTheme,
  NavigationContainer,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import CameraScreen from './features/camera/CameraScreen';
import DayDetailScreen from './features/dayDetail/DayDetailScreen';
import ExportScreen from './features/export/ExportScreen';
import HomeScreen from './features/home/HomeScreen';
import LicensesScreen from './features/licenses/LicensesScreen';
import LicenseTextScreen from './features/licenses/LicenseTextScreen';
import PreviewScreen from './features/dayDetail/PreviewScreen';
import SettingsScreen from './features/settings/SettingsScreen';
import { useExportStartup } from './features/export/useExportStartup';
import { usePreviewRestore } from './features/dayDetail/usePreviewRestore';
import { useNotificationScheduler } from './features/notifications/useNotificationScheduler';
import { neo } from './shared/theme/colors';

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

  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const handleNavigationReady = usePreviewRestore(navigationRef);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <NavigationContainer
        ref={navigationRef}
        theme={navigationTheme}
        onReady={handleNavigationReady}
      >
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
