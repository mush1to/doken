import { useCallback, useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import { COMMENT_MAX_LENGTH, normalizeComment } from '../camera/comment';
import { neo } from '../theme/colors';
import { OVERLAY_COLOR } from '../theme/overlay';
import { SHADOW_CARD } from '../theme/shadows';
import PrimaryButton from './ui/PrimaryButton';
import SecondaryButton from './ui/SecondaryButton';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../theme/fonts';

type Props = {
  visible: boolean;
  initialComment: string;
  onSubmit: (comment: string) => void;
  onCancel: () => void;
};

export default function CommentModal({ visible, initialComment, onSubmit, onCancel }: Props) {
  const [draft, setDraft] = useState('');

  useEffect(() => {
    if (visible) {
      setDraft(initialComment);
    }
  }, [initialComment, visible]);

  const handleCancel = useCallback(() => {
    setDraft('');
    onCancel();
  }, [onCancel]);

  const handleSubmit = useCallback(() => {
    const comment = normalizeComment(draft);

    setDraft('');
    onSubmit(comment);
  }, [draft, onSubmit]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleCancel}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>コメント</Text>
          <TextInput
            accessibilityLabel="コメントを入力"
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder="コメント（任意）"
            placeholderTextColor={neo.inkMuted}
            maxLength={COMMENT_MAX_LENGTH}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleSubmit}
          />
          <View style={styles.buttonRow}>
            <SecondaryButton
              label="キャンセル"
              onPress={handleCancel}
              style={styles.button}
            />
            <PrimaryButton label="確定" onPress={handleSubmit} style={styles.button} />
          </View>
        </View>
      </View>
    </Modal>
  );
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
  input: {
    minHeight: 48,
    marginBottom: 20,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: neo.canvas,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    fontSize: 16,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
  },
});
