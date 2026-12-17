import type { ReactNode } from 'react';
import type { StyleProp, TextStyle } from 'react-native';

import { StyleSheet, Text, View } from 'react-native';
import { neo } from '../../theme/colors';
import { OVERLAY_COLOR } from '../../theme/overlay';
import { SHADOW_CARD } from '../../theme/shadows';
import { FORM_UDP_GOTHIC_BOLD } from '../../theme/fonts';

type Props = {
  title: string;
  titleStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  children?: ReactNode;
};

export default function ModalCard({ title, titleStyle, accessibilityLabel, children }: Props) {
  return (
    <View style={styles.overlay}>
      <View style={styles.card} accessibilityLabel={accessibilityLabel}>
        <Text style={[styles.title, titleStyle]}>{title}</Text>
        {children}
      </View>
    </View>
  );
}

export const MODAL_ACTION_STYLE = { flex: 1 } as const;

export function ModalActions({ children }: { children: ReactNode }) {
  return <View style={styles.buttonRow}>{children}</View>;
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: OVERLAY_COLOR,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    padding: 24,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_CARD,
  },
  title: {
    marginBottom: 12,
    fontSize: 20,
    lineHeight: 26,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    textAlign: 'center',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
  },
});
