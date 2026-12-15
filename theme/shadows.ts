import { PixelRatio } from 'react-native';
import { neo } from './colors';

const SHADOW_CARD_OFFSET = Number(PixelRatio.roundToNearestPixel(6).toFixed(4));

export const SHADOW_CARD = `${SHADOW_CARD_OFFSET}px ${SHADOW_CARD_OFFSET}px 0px 0px ${neo.ink}`;
