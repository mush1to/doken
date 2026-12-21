import { neo } from './colors';

const hexToRgba = (hex: string, alpha: number): string => {
  const value = hex.replace('#', '');
  const red = parseInt(value.slice(0, 2), 16);
  const green = parseInt(value.slice(2, 4), 16);
  const blue = parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
};

export const OVERLAY_COLOR = hexToRgba(neo.ink, 0.45);
export const OVERLAY_TEXT_COLOR = '#FFFFFF';
export const OVERLAY_TEXT_SHADOW_COLOR = 'rgba(0, 0, 0, 0.8)';
export const PLAYER_CONTROL_BAR_COLOR = hexToRgba(neo.ink, 0.6);
export const PLAYER_SEEK_TRACK_COLOR = hexToRgba(neo.surface, 0.35);
