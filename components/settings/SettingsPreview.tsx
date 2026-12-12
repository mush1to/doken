import type { TextOverlaySettings } from '../../types/settings';

import { StyleSheet, Text, View } from 'react-native';
import TextOverlay from '../camera/TextOverlay';
import {
  TEXT_OVERLAY_BASE_HEIGHT,
  TEXT_OVERLAY_BASE_WIDTH,
} from '../../camera/textOverlayLayout';
import { neo } from '../../theme/colors';
import { FORM_UDP_GOTHIC_REGULAR } from '../../theme/fonts';

const PREVIEW_TIME = '12:34';
const PREVIEW_COMMENT = 'コメントのプレビュー';

type Props = {
  settings: TextOverlaySettings;
};

export default function SettingsPreview({ settings }: Props) {
  return (
    <View style={styles.container}>
      <View
        style={styles.stage}
        accessibilityLabel={`プレビュー 時刻 ${PREVIEW_TIME} コメント ${PREVIEW_COMMENT}`}
      >
        <TextOverlay time={PREVIEW_TIME} comment={PREVIEW_COMMENT} settings={settings} />
      </View>
      <Text style={styles.caption}>
        {TEXT_OVERLAY_BASE_WIDTH}×{TEXT_OVERLAY_BASE_HEIGHT} をこの枠に縮小して表示しています。
        書き出しでは元の大きさで描画されます。
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  stage: {
    aspectRatio: TEXT_OVERLAY_BASE_WIDTH / TEXT_OVERLAY_BASE_HEIGHT,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: neo.inkMuted,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  caption: {
    fontSize: 12,
    lineHeight: 18,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
});
