import { useCallback, useEffect, useState } from 'react';
import { Modal, StyleSheet, TextInput } from 'react-native';
import { COMMENT_MAX_LENGTH, normalizeComment } from '../camera/comment';
import ModalCard, { MODAL_ACTION_STYLE, ModalActions } from './ui/ModalCard';
import PrimaryButton from './ui/PrimaryButton';
import SecondaryButton from './ui/SecondaryButton';
import { neo } from '../theme/colors';
import { FORM_UDP_GOTHIC_REGULAR } from '../theme/fonts';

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
      <ModalCard title="コメント">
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
        <ModalActions>
          <SecondaryButton label="キャンセル" onPress={handleCancel} style={MODAL_ACTION_STYLE} />
          <PrimaryButton label="確定" onPress={handleSubmit} style={MODAL_ACTION_STYLE} />
        </ModalActions>
      </ModalCard>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
});
