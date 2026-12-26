import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../theme/fonts';

export const TEXT_OVERLAY_FONT_KEYS = [
  'rounded-mgenplus-1p-heavy',
  'rounded-mgenplus-1p-regular',
  FORM_UDP_GOTHIC_BOLD,
  FORM_UDP_GOTHIC_REGULAR,
] as const;

export type TextOverlayFont = (typeof TEXT_OVERLAY_FONT_KEYS)[number];

export type TextOverlaySettings = {
  timeFont: TextOverlayFont;
  timeFontSize: number;
  commentFont: TextOverlayFont;
  commentFontSize: number;
  textGap: number;
};

export type NotificationSettings = {
  hourlyEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStartHour: number;
  quietHoursEndHour: number;
};

export type ExportSettings = {
  simpleTime: boolean;
};

export type AppSettings = {
  textOverlay: TextOverlaySettings;
  notifications: NotificationSettings;
};
