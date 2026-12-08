import type { TextOverlaySettings } from '../types/settings';

export const TEXT_OVERLAY_BASE_WIDTH = 1920;
export const TEXT_OVERLAY_BASE_HEIGHT = 1080;
export const TEXT_OVERLAY_COMPACT_MAX_FONT_SIZE = 64;
export const TEXT_OVERLAY_COMPACT_WIDTH = 800;
export const TEXT_OVERLAY_COMPACT_HEIGHT = 400;
export const TEXT_OVERLAY_SHADOW_OFFSET = 2;
export const TEXT_OVERLAY_SHADOW_RADIUS = 4;
export const TEXT_OVERLAY_LINE_HEIGHT_RATIO = 1.2;

export type TextOverlayFrameMode = 'compact' | 'full-frame';

export type TextOverlayFrame = {
  mode: TextOverlayFrameMode;
  width: number;
  height: number;
};

export type TextOverlayMetrics = {
  frame: TextOverlayFrame;
  scale: number;
  time: {
    fontFamily: string;
    fontSize: number;
    lineHeight: number;
  };
  comment: {
    fontFamily: string;
    fontSize: number;
    lineHeight: number;
    marginTop: number;
  };
  shadowOffsetY: number;
  shadowRadius: number;
};

export function getTextOverlayFrame(
  settings: Pick<TextOverlaySettings, 'timeFontSize' | 'commentFontSize'>,
): TextOverlayFrame {
  const usesFullFrame =
    settings.timeFontSize > TEXT_OVERLAY_COMPACT_MAX_FONT_SIZE ||
    settings.commentFontSize > TEXT_OVERLAY_COMPACT_MAX_FONT_SIZE;

  return usesFullFrame
    ? { mode: 'full-frame', width: TEXT_OVERLAY_BASE_WIDTH, height: TEXT_OVERLAY_BASE_HEIGHT }
    : { mode: 'compact', width: TEXT_OVERLAY_COMPACT_WIDTH, height: TEXT_OVERLAY_COMPACT_HEIGHT };
}

export function getTextOverlayScale(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 0;
  }

  return Math.min(width / TEXT_OVERLAY_BASE_WIDTH, height / TEXT_OVERLAY_BASE_HEIGHT);
}

export function createTextOverlayMetrics(
  settings: TextOverlaySettings,
  width: number,
  height: number,
): TextOverlayMetrics {
  const scale = getTextOverlayScale(width, height);

  return {
    frame: getTextOverlayFrame(settings),
    scale,
    time: {
      fontFamily: settings.timeFont,
      fontSize: settings.timeFontSize * scale,
      lineHeight: settings.timeFontSize * scale * TEXT_OVERLAY_LINE_HEIGHT_RATIO,
    },
    comment: {
      fontFamily: settings.commentFont,
      fontSize: settings.commentFontSize * scale,
      lineHeight: settings.commentFontSize * scale * TEXT_OVERLAY_LINE_HEIGHT_RATIO,
      marginTop: settings.textGap * scale,
    },
    shadowOffsetY: TEXT_OVERLAY_SHADOW_OFFSET * scale,
    shadowRadius: TEXT_OVERLAY_SHADOW_RADIUS * scale,
  };
}
