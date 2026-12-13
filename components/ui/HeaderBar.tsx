import type { ReactNode } from 'react';
import type { StyleProp, TextStyle } from 'react-native';

import { StyleSheet, Text, View } from 'react-native';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { neo } from '../../theme/colors';
import HeaderAction from './HeaderAction';
import IconButton from './IconButton';
import { FORM_UDP_GOTHIC_BOLD } from '../../theme/fonts';

interface Props {
  title: string;
  onBack?: () => void;
  right?: ReactNode;
  titleStyle?: StyleProp<TextStyle>;
  variant?: 'compact' | 'page';
}

export default function HeaderBar({
  title,
  onBack,
  right,
  titleStyle,
  variant = 'compact',
}: Props) {
  const insets = useSafeAreaInsets();

  if (variant === 'page') {
    return (
      <View style={[styles.page, { paddingTop: 20 + insets.top }]}>
        <View style={styles.pageRow}>
          {onBack ? (
            <HeaderAction
              icon={ChevronLeft}
              tint={neo.surface}
              accessibilityLabel="戻る"
              onPress={onBack}
            />
          ) : null}
          <Text numberOfLines={1} style={[styles.pageTitle, titleStyle]}>
            {title}
          </Text>
          <View style={styles.pageActions}>
            {onBack && (right === undefined || right === null) ? (
              <View style={styles.pageSpacer} />
            ) : null}
            {right}
          </View>
        </View>
        <View style={styles.pageRule} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.row, { paddingTop: 12 + insets.top }]}>
        <View style={styles.side}>
          {onBack ? (
            <IconButton icon={ChevronLeft} accessibilityLabel="戻る" onPress={onBack} />
          ) : null}
        </View>
        <Text numberOfLines={1} style={[styles.title, titleStyle]}>
          {title}
        </Text>
        <View style={[styles.side, styles.sideRight]}>{right}</View>
      </View>
      <View style={styles.rule} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: neo.canvas,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  side: {
    width: 40,
    alignItems: 'flex-start',
  },
  sideRight: {
    alignItems: 'flex-end',
  },
  title: {
    flex: 1,
    fontSize: 18,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    textAlign: 'center',
  },
  rule: {
    height: 3,
    backgroundColor: neo.ink,
  },
  page: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    backgroundColor: neo.canvas,
  },
  pageRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pageTitle: {
    flex: 1,
    fontSize: 18,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    textAlign: 'center',
  },
  pageSpacer: {
    width: 46,
  },
  pageActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pageRule: {
    height: 3,
    marginTop: 18,
    backgroundColor: neo.ink,
  },
});
