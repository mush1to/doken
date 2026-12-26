import type { TextOverlaySettings } from '../../../shared/types/settings';

import { StyleSheet, View } from 'react-native';
import TextOverlay from '../../camera/components/TextOverlay';
import { TEXT_OVERLAY_BASE_HEIGHT, TEXT_OVERLAY_BASE_WIDTH } from '../../camera/textOverlayLayout';
import { neo } from '../../../shared/theme/colors';
import { FRAME_BORDER_STYLE } from '../../../shared/theme/styles';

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
    ...FRAME_BORDER_STYLE,
  },
});
