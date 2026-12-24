export const TEXT_OVERLAY_FONT_KEYS = [
  'rounded-mgenplus-1p-heavy',
  'rounded-mgenplus-1p-regular',
  'FORMUDPGothic-Bold',
  'FORMUDPGothic-Regular',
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
