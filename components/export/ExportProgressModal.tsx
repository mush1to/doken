import type { ReactNode } from 'react';
import type { ExportModalAction, ExportModalView } from '../../export/exportProgressCopy';

import { Modal, StyleSheet, Text, View } from 'react-native';
import ModalCard, { MODAL_ACTION_STYLE, ModalActions } from '../ui/ModalCard';
import { neo } from '../../theme/colors';
import PrimaryButton from '../ui/PrimaryButton';
import SecondaryButton from '../ui/SecondaryButton';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../../theme/fonts';

type Props = {
  view: ExportModalView | null;
  onAction: (action: ExportModalAction) => void;
};

const ACTION_LABELS: Readonly<Record<ExportModalAction, string>> = {
  cancel: '中止する',
  retry: '再試行',
  save: '保存',
  close: '閉じる',
};

function ProgressBar({ percent }: { percent: number }) {
  const width = `${Math.max(0, Math.min(100, percent))}%` as const;

  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width }]} />
    </View>
  );
}

function renderBody(view: ExportModalView): ReactNode {
  if (view.kind === 'progress') {
    return (
      <>
        <Text style={styles.percent}>{view.percent}%</Text>
        <ProgressBar percent={view.percent} />
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>{view.stage}</Text>
          <Text style={styles.metaValue}>{view.elapsed}</Text>
        </View>
      </>
    );
  }

  if (view.kind === 'interrupted') {
    return (
      <>
        <Text style={styles.body}>{view.message}</Text>
        <Text style={styles.percent}>{view.percent}%</Text>
        <ProgressBar percent={view.percent} />
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>{view.stage}</Text>
        </View>
      </>
    );
  }

  if (view.kind === 'success') {
    return (
      <>
        <Text style={styles.body}>{view.detail}</Text>
        {view.saveNote === null ? null : (
          <Text style={[styles.saveNote, view.saveTone === 'error' ? styles.saveNoteError : null]}>
            {view.saveNote}
          </Text>
        )}
        <Text style={styles.hint}>動画はアプリ内の書き出しフォルダに保存されています。</Text>
      </>
    );
  }

  return <Text style={styles.body}>{view.message}</Text>;
}

export default function ExportProgressModal({ view, onAction }: Props) {
  if (view === null) {
    return null;
  }

  const primaryAction: ExportModalAction | null = view.actions.includes('save')
    ? 'save'
    : view.actions.includes('retry')
      ? 'retry'
      : view.actions.includes('cancel')
        ? 'cancel'
        : null;
  const secondaryActions = view.actions.filter((action) => action !== primaryAction);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => undefined}>
      <ModalCard title={view.title} titleStyle={styles.title} accessibilityLabel={view.title}>
        {renderBody(view)}
        {view.actions.length === 0 ? null : (
          <ModalActions>
            {secondaryActions.map((action) => (
              <SecondaryButton
                key={action}
                label={ACTION_LABELS[action]}
                onPress={() => onAction(action)}
                style={MODAL_ACTION_STYLE}
              />
            ))}
            {primaryAction === null ? null : (
              <PrimaryButton
                label={ACTION_LABELS[primaryAction]}
                tone={primaryAction === 'cancel' ? 'danger' : 'primary'}
                onPress={() => onAction(primaryAction)}
                style={MODAL_ACTION_STYLE}
              />
            )}
          </ModalActions>
        )}
      </ModalCard>
    </Modal>
  );
}

const styles = StyleSheet.create({
  title: {
    marginBottom: 14,
  },
  body: {
    marginBottom: 12,
    fontSize: 14,
    lineHeight: 22,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
    textAlign: 'center',
  },
  percent: {
    fontSize: 40,
    lineHeight: 46,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 16,
    marginTop: 8,
    backgroundColor: neo.surfaceMuted,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: neo.mint,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  metaLabel: {
    fontSize: 13,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  metaValue: {
    fontSize: 13,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
  },
  saveNote: {
    marginBottom: 8,
    fontSize: 13,
    lineHeight: 20,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    textAlign: 'center',
  },
  saveNoteError: {
    color: neo.ink,
  },
  hint: {
    marginBottom: 16,
    fontSize: 12,
    lineHeight: 18,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
    textAlign: 'center',
  },
});
