import { Modal, StyleSheet, Text } from 'react-native';
import ModalCard, { MODAL_ACTION_STYLE, ModalActions } from './ui/ModalCard';
import PrimaryButton from './ui/PrimaryButton';
import SecondaryButton from './ui/SecondaryButton';
import { neo } from '../theme/colors';
import { FORM_UDP_GOTHIC_REGULAR } from '../theme/fonts';

interface Props {
  visible: boolean;
  title: string;
  message: string;
  cancelLabel?: string;
  confirmLabel?: string;
  confirmTone?: 'primary' | 'danger';
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function ConfirmModal({
  visible,
  title,
  message,
  cancelLabel = 'キャンセル',
  confirmLabel = 'OK',
  confirmTone = 'primary',
  loading = false,
  onCancel,
  onConfirm,
}: Props) {
  const handleRequestClose = () => {
    if (!loading) onCancel();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleRequestClose}>
      <ModalCard title={title}>
        <Text style={styles.message}>{message}</Text>
        <ModalActions>
          <SecondaryButton
            label={cancelLabel}
            onPress={onCancel}
            disabled={loading}
            style={MODAL_ACTION_STYLE}
          />
          <PrimaryButton
            testID="confirm-modal-confirm"
            label={confirmLabel}
            tone={confirmTone}
            loading={loading}
            onPress={onConfirm}
            style={MODAL_ACTION_STYLE}
          />
        </ModalActions>
      </ModalCard>
    </Modal>
  );
}

const styles = StyleSheet.create({
  message: {
    marginBottom: 20,
    fontSize: 14,
    lineHeight: 22,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
    textAlign: 'center',
  },
});
