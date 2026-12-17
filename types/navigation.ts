import type { NativeStackScreenProps } from '@react-navigation/native-stack';

export type PreviewParams = {
  uri: string;
  startedAt: number;
  durationMs: number;
  comment: string;
  width: number;
  height: number;
  fps: number;
};

export type RootStackParamList = {
  Home: undefined;
  Camera: undefined;
  Preview: PreviewParams;
  DayDetail: { dayId: string };
  Export: { dayId: string };
  Settings: undefined;
  Licenses: undefined;
  LicenseText: { id: string };
};

export type ScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<
  RootStackParamList,
  T
>;
