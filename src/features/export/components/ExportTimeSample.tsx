import type { TextOverlaySettings } from '../../../shared/types/settings';

import { StyleSheet, View } from 'react-native';
import TextOverlay from '../../camera/components/TextOverlay';
import { TEXT_OVERLAY_BASE_HEIGHT, TEXT_OVERLAY_BASE_WIDTH } from '../../camera/textOverlayLayout';
import { neo } from '../../../shared/theme/colors';
import { formatExportClock } from '../exportCopy';

const SAMPLE_CLOCK = '17:34';
const SAMPLE_SCALE = 28 / 96;
const SAMPLE_FRAME_WIDTH = TEXT_OVERLAY_BASE_WIDTH * SAMPLE_SCALE;
const SAMPLE_FRAME_HEIGHT = TEXT_OVERLAY_BASE_HEIGHT * SAMPLE_SCALE;

type Props = {
  simpleTime: boolean;
  settings: TextOverlaySettings;
};

export default function ExportTimeSample({ simpleTime, settings }: Props) {
  return (
    <View style={styles.band}>
      <View style={styles.frame}>
        <TextOverlay
          time={formatExportClock(SAMPLE_CLOCK, simpleTime)}
          comment=""
          settings={settings}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    width: '100%',
    height: 62,
    marginTop: 12,
    overflow: 'hidden',
    backgroundColor: neo.ink,
  },
  frame: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: SAMPLE_FRAME_WIDTH,
    height: SAMPLE_FRAME_HEIGHT,
    marginLeft: -SAMPLE_FRAME_WIDTH / 2,
    marginTop: -SAMPLE_FRAME_HEIGHT / 2,
  },
});
