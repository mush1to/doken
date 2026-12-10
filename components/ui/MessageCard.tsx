import type { ReactNode } from 'react';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { Text, View } from 'react-native';

export type MessageCardStyles = {
  messageContainer: StyleProp<ViewStyle>;
  messageCard: StyleProp<ViewStyle>;
  messageTitle: StyleProp<TextStyle>;
  messageBody: StyleProp<TextStyle>;
  messageActions: StyleProp<ViewStyle>;
};

export function MessageCard({
  title,
  body,
  children,
  styles,
}: {
  title: string;
  body: string;
  children?: ReactNode;
  styles: MessageCardStyles;
}) {
  return (
    <View style={styles.messageContainer}>
      <View style={styles.messageCard}>
        <Text style={styles.messageTitle}>{title}</Text>
        <Text style={styles.messageBody}>{body}</Text>
        {children ? <View style={styles.messageActions}>{children}</View> : null}
      </View>
    </View>
  );
}
