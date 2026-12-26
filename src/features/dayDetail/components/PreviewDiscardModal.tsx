import { Modal, StyleSheet, Text } from 'react-native';
import ModalCard, { MODAL_ACTION_STYLE, ModalActions } from '../../../shared/ui/ModalCard';
import PrimaryButton from '../../../shared/ui/PrimaryButton';
import SecondaryButton from '../../../shared/ui/SecondaryButton';
import { neo } from '../../../shared/theme/colors';
import { FORM_UDP_GOTHIC_REGULAR } from '../../../shared/theme/fonts';

type Props = {
  visible: boolean;
  onDiscard: () => void;
  onClose: () => void;
};

export default function PreviewDiscardModal({ visible, onDiscard, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <ModalCard title="動画を破棄しますか？">
        <Text style={styles.message}>
          保存していない動画は削除されます。この操作は取り消せません。
        </Text>
        <ModalActions>
          <PrimaryButton
            testID="preview-discard-confirm"
            label="破棄"
            tone="danger"
            onPress={onDiscard}
            style={MODAL_ACTION_STYLE}
          />
          <SecondaryButton label="戻る" onPress={onClose} style={MODAL_ACTION_STYLE} />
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
