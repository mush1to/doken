import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import type { LoadStatus } from '../../hooks/useLoadStatus';

import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { neo } from '../../theme/colors';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../../theme/fonts';
import PrimaryButton from './PrimaryButton';

type StateBoxProps = {
  accessibilityLabel: string;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

export function StateBox({
  accessibilityLabel,
  title,
  body,
  actionLabel,
  onAction,
  loading = false,
  style,
  textStyle,
}: StateBoxProps) {
  return (
    <View style={[styles.box, style]} accessibilityLabel={accessibilityLabel}>
      {loading ? <ActivityIndicator size="small" color={neo.ink} /> : null}
      <Text style={[styles.title, textStyle]}>{title}</Text>
      {body === undefined ? null : <Text style={styles.body}>{body}</Text>}
      {actionLabel === undefined ? null : (
        <PrimaryButton label={actionLabel} onPress={() => onAction?.()} style={styles.button} />
      )}
    </View>
  );
}

type Props = {
  status: LoadStatus;
  onRetry: () => void;
  body?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

export default function LoadState({ status, onRetry, body, style, textStyle }: Props) {
  if (status === 'loading') {
    return (
      <StateBox
        accessibilityLabel="読込中"
        loading
        title="読み込み中"
        style={style}
        textStyle={textStyle}
      />
    );
  }

  if (status === 'error') {
    return (
      <StateBox
        accessibilityLabel="読込失敗"
        title="読み込みに失敗しました"
        body={body}
        actionLabel="再試行"
        onAction={onRetry}
        style={style}
        textStyle={textStyle}
      />
    );
  }

  return null;
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 32,
  },
  title: {
    fontSize: 16,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    textAlign: 'center',
  },
  body: {
    fontSize: 14,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
    textAlign: 'center',
  },
  button: {
    minWidth: 160,
  },
});
