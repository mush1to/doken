import { neo } from './colors';

export const hexToRgba = (hex: string, alpha: number): string => {
  const value = hex.replace('#', '');
  const red = parseInt(value.slice(0, 2), 16);
  const green = parseInt(value.slice(2, 4), 16);
  const blue = parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
};

export const OVERLAY_COLOR = hexToRgba(neo.ink, 0.45);
export const OVERLAY_TEXT_COLOR = '#FFFFFF';
export const OVERLAY_TEXT_SHADOW_COLOR = 'rgba(0, 0, 0, 0.8)';
