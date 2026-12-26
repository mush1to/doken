import { Modal, StyleSheet, Text } from 'react-native';
import ModalCard, { MODAL_ACTION_STYLE, ModalActions } from '../../../shared/ui/ModalCard';
import PrimaryButton from '../../../shared/ui/PrimaryButton';
import SecondaryButton from '../../../shared/ui/SecondaryButton';
import { neo } from '../../../shared/theme/colors';
import { FORM_UDP_GOTHIC_REGULAR } from '../../../shared/theme/fonts';

type Props = {
  visible: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onCancel: () => void;
};

export default function PreviewLeaveConfirmModal({ visible, onSave, onDiscard, onCancel }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <ModalCard title="保存しますか？">
        <Text style={styles.message}>保存せずに戻ると、この動画は削除されます。</Text>
        <ModalActions>
          <PrimaryButton
            label="破棄する"
            tone="danger"
            onPress={onDiscard}
            style={MODAL_ACTION_STYLE}
          />
          <PrimaryButton label="保存する" onPress={onSave} style={MODAL_ACTION_STYLE} />
        </ModalActions>
        <SecondaryButton label="戻る" onPress={onCancel} style={styles.cancelButton} />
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
  cancelButton: {
    marginTop: 12,
  },
});
