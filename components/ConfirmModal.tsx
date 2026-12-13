import { Modal, StyleSheet, Text, View } from 'react-native';
import { neo } from '../theme/colors';
import { OVERLAY_COLOR } from '../theme/overlay';
import { SHADOW_CARD } from '../theme/shadows';
import PrimaryButton from './ui/PrimaryButton';
import SecondaryButton from './ui/SecondaryButton';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../theme/fonts';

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
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.buttonRow}>
            <SecondaryButton
              label={cancelLabel}
              onPress={onCancel}
              disabled={loading}
              style={styles.button}
            />
            <PrimaryButton
              testID="confirm-modal-confirm"
              label={confirmLabel}
              tone={confirmTone}
              loading={loading}
              onPress={onConfirm}
              style={styles.button}
            />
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
  message: {
    marginBottom: 20,
    fontSize: 14,
    lineHeight: 22,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
    textAlign: 'center',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
  },
});
