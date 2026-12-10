import type { ReactNode } from 'react';

import { StyleSheet, Text, View } from 'react-native';
import { neo } from '../../theme/colors';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../../theme/fonts';
import { SHADOW_CARD } from '../../theme/shadows';

type Props = {
  variant: 'capture' | 'preview';
  title: string;
  body: string;
  children?: ReactNode;
};

export default function MessageCard({ variant, title, body, children }: Props) {
  const capture = variant === 'capture';

  return (
    <View style={[styles.container, capture ? styles.containerCapture : styles.containerPreview]}>
      <View style={[styles.card, capture ? styles.cardCapture : styles.cardPreview]}>
        <Text style={[styles.title, capture ? styles.titleCapture : null]}>{title}</Text>
        <Text style={[styles.body, capture ? styles.bodyCapture : styles.bodyPreview]}>{body}</Text>
        {children ? (
          <View style={capture ? styles.actionsCapture : styles.actionsPreview}>{children}</View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  containerCapture: {
    padding: 20,
  },
  containerPreview: {
    padding: 24,
  },
  card: {
    width: '100%',
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_CARD,
  },
  cardCapture: {
    maxWidth: 360,
    padding: 24,
  },
  cardPreview: {
    gap: 12,
    padding: 20,
  },
  title: {
    fontSize: 20,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  titleCapture: {
    marginBottom: 12,
  },
  body: {
    fontSize: 15,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  bodyCapture: {
    lineHeight: 24,
  },
  bodyPreview: {
    lineHeight: 22,
  },
  actionsCapture: {
    marginTop: 20,
  },
  actionsPreview: {
    gap: 10,
  },
});
