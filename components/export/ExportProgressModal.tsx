import type { ReactNode } from 'react';
import type { ExportModalAction, ExportModalView } from '../../export/exportProgressCopy';

import { Modal, StyleSheet, Text, View } from 'react-native';
import { neo } from '../../theme/colors';
import { OVERLAY_COLOR } from '../../theme/overlay';
import { SHADOW_CARD } from '../../theme/shadows';
import PrimaryButton from '../ui/PrimaryButton';
import SecondaryButton from '../ui/SecondaryButton';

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
          <Text
            style={[styles.saveNote, view.saveTone === 'error' ? styles.saveNoteError : null]}
          >
            {view.saveNote}
          </Text>
        )}
        <Text style={styles.hint}>動画はアプリ内の書き出しフォルダに保存されています。</Text>
      </>
    );
  }

  if (view.kind === 'failure') {
    return (
      <>
        <Text style={styles.body}>{view.message}</Text>
        {view.diagnostic === null ? null : (
          <Text style={styles.diagnostic}>{`[${view.diagnostic}]`}</Text>
        )}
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
      <View style={styles.overlay}>
        <View style={styles.card} accessibilityLabel={view.title}>
          <Text style={styles.title}>{view.title}</Text>
          {renderBody(view)}
          {view.actions.length === 0 ? null : (
            <View style={styles.buttonRow}>
              {secondaryActions.map((action) => (
                <SecondaryButton
                  key={action}
                  label={ACTION_LABELS[action]}
                  onPress={() => onAction(action)}
                  style={styles.button}
                />
              ))}
              {primaryAction === null ? null : (
                <PrimaryButton
                  label={ACTION_LABELS[primaryAction]}
                  tone={primaryAction === 'cancel' ? 'danger' : 'primary'}
                  onPress={() => onAction(primaryAction)}
                  style={styles.button}
                />
              )}
            </View>
          )}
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
    marginBottom: 14,
    fontSize: 20,
    lineHeight: 26,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
    textAlign: 'center',
  },
  body: {
    marginBottom: 12,
    fontSize: 14,
    lineHeight: 22,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Regular',
    textAlign: 'center',
  },
  percent: {
    fontSize: 40,
    lineHeight: 46,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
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
    fontFamily: 'FORMUDPGothic-Regular',
  },
  metaValue: {
    fontSize: 13,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
    fontVariant: ['tabular-nums'],
  },
  saveNote: {
    marginBottom: 8,
    fontSize: 13,
    lineHeight: 20,
    color: neo.ink,
    fontFamily: 'FORMUDPGothic-Bold',
    textAlign: 'center',
  },
  saveNoteError: {
    color: neo.ink,
  },
  diagnostic: {
    marginBottom: 12,
    fontSize: 10,
    lineHeight: 14,
    color: neo.inkMuted,
    fontFamily: 'FORMUDPGothic-Regular',
    textAlign: 'center',
  },
  hint: {
    marginBottom: 16,
    fontSize: 12,
    lineHeight: 18,
    color: neo.inkMuted,
    fontFamily: 'FORMUDPGothic-Regular',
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
