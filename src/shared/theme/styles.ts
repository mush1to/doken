import { neo } from './colors';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from './fonts';
import { SHADOW_CARD } from './shadows';

export const CARD_SURFACE_STYLE = {
  backgroundColor: neo.surface,
  borderWidth: 3,
  borderColor: neo.ink,
  borderRadius: 4,
  boxShadow: SHADOW_CARD,
} as const;

export const FRAME_BORDER_STYLE = {
  borderWidth: 3,
  borderColor: neo.ink,
  borderRadius: 4,
} as const;

export const MUTED_PANEL_STYLE = {
  gap: 10,
  marginTop: 12,
  padding: 12,
  backgroundColor: neo.surfaceMuted,
  borderWidth: 2,
  borderColor: neo.ink,
  borderRadius: 4,
} as const;

export const PRESSED_STYLE = {
  opacity: 0.6,
} as const;

export const DISABLED_STYLE = {
  opacity: 0.6,
} as const;

export const CAPTION_TEXT_STYLE = {
  fontSize: 12,
  lineHeight: 18,
  color: neo.inkMuted,
  fontFamily: FORM_UDP_GOTHIC_REGULAR,
} as const;

export const LABEL_TEXT_STYLE = {
  fontSize: 15,
  color: neo.ink,
  fontFamily: FORM_UDP_GOTHIC_BOLD,
} as const;
