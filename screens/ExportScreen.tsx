import type { ReactNode } from 'react';
import type { SelectionClip, TargetDayOffset } from '../export/exportTypes';
import type { ExportFormatDraft } from '../export/exportChoices';
import type { ExportModalAction } from '../export/exportProgressCopy';
import type { LucideIcon } from 'lucide-react-native';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CalendarDays from 'lucide-react-native/icons/calendar-days';
import Download from 'lucide-react-native/icons/download';
import Film from 'lucide-react-native/icons/film';
import Gauge from 'lucide-react-native/icons/gauge';
import Layers from 'lucide-react-native/icons/layers';
import Ratio from 'lucide-react-native/icons/ratio';
import ChoiceGroup from '../components/export/ChoiceGroup';
import ExportClipRow from '../components/export/ExportClipRow';
import ExportProgressModal from '../components/export/ExportProgressModal';
import TargetDaySelector from '../components/export/TargetDaySelector';
import ConfirmModal from '../components/ConfirmModal';
import HeaderBar from '../components/ui/HeaderBar';
import PrimaryButton from '../components/ui/PrimaryButton';
import SecondaryButton from '../components/ui/SecondaryButton';
import { canStartExport } from '../export/exportChoices';
import {
  buildExportConfirmMessage,
  EXPORT_EMPTY_DAY_NOTICE,
  EXPORT_EMPTY_SELECTION_NOTICE,
  formatExportDuration,
} from '../export/exportCopy';
import { loadSelectionSnapshot } from '../export/exportData';
import { DEFAULT_TARGET_DAY, resolveTargetDayIds, TARGET_DAY_OPTIONS } from '../export/exportDays';
import {
  createExportScreenState,
  readAllSelected,
  readChoiceState,
  readExportRequest,
  readRunRequest,
  readSelectedClips,
  withExportClipFormats,
  withExportClips,
  withFormatChoice,
  withSelectAll,
  withSelectNone,
  withTargetDay,
  withToggleClip,
  type ExportScreenState,
} from '../export/exportScreenState';
import { isRunActive } from '../export/exportRunState';
import { resolveExportModalView } from '../export/exportProgressCopy';
import { EXPORT_SAVE_UNLINKED_NOTICE } from '../export/exportSave';
import { readSaveFileFn } from '../export/exportSaveNative';
import { buildExportSaveFileName, runExportSave } from '../export/exportSave';
import { describeClipMix, summarizeSelection } from '../export/exportSelection';
import { useExportAppState } from '../export/useExportAppState';
import { cleanupWhenIdle } from '../export/exportStartup';
import { getExportRunner } from '../export/exportRunnerInstance';
import { useExportRun } from '../export/useExportRun';
import { getTextOverlaySettings } from '../storage/settings';
import { neo } from '../theme/colors';
import { SHADOW_CARD, SHADOW_STICKER } from '../theme/shadows';
import type { ScreenProps } from '../types/navigation';
import { formatDayLabel } from '../utils/dayLabel';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../theme/fonts';
import { RETRY_LATER_NOTICE } from '../utils/notices';

type LoadStatus = 'loading' | 'ready' | 'error';

const readLocalNow = () => Date.now();

const SectionCard = ({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) => (
  <View style={styles.card}>
    <View style={styles.cardHeader}>
      <View style={styles.cardIcon}>
        <Icon size={20} color={neo.ink} />
      </View>
      <Text style={styles.cardTitle}>{title}</Text>
    </View>
    <View style={styles.cardBody}>{children}</View>
  </View>
);

const Divider = () => <View style={styles.divider} />;

const LoadState = ({ status, onRetry }: { status: LoadStatus; onRetry: () => void }) => {
  if (status === 'loading') {
    return (
      <View style={styles.stateBox} accessibilityLabel="読込中">
        <ActivityIndicator size="small" color={neo.ink} />
        <Text style={styles.stateText}>読み込み中</Text>
      </View>
    );
  }

  if (status === 'error') {
    return (
      <View style={styles.stateBox} accessibilityLabel="読込失敗">
        <Text style={styles.stateText}>読み込みに失敗しました</Text>
        <Text style={styles.stateBody}>{RETRY_LATER_NOTICE}</Text>
        <PrimaryButton label="再試行" onPress={onRetry} style={styles.stateButton} />
      </View>
    );
  }

  return null;
};

const createInitialExportView = () => {
  const nowMs = readLocalNow();

  return {
    state: createExportScreenState(nowMs),
    dayIds: resolveTargetDayIds(nowMs),
  };
};

export default function ExportScreen({ navigation }: ScreenProps<'Export'>) {
  useExportAppState();

  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [initial] = useState(createInitialExportView);
  const [state, setState] = useState<ExportScreenState>(initial.state);
  const [dayIds, setDayIds] = useState(initial.dayIds);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [cancelConfirmVisible, setCancelConfirmVisible] = useState(false);
  const [clockMs, setClockMs] = useState(readLocalNow);
  const requestRef = useRef(0);
  const targetDayRef = useRef<TargetDayOffset>(DEFAULT_TARGET_DAY);
  const run = useExportRun();
  const runActive = isRunActive(run);
  const modalView = resolveExportModalView(run, clockMs);

  const load = useCallback(async (targetDay: TargetDayOffset) => {
    const nowMs = readLocalNow();
    const ids = resolveTargetDayIds(nowMs);
    const request = requestRef.current + 1;
    const dayId = ids[targetDay];

    requestRef.current = request;
    targetDayRef.current = targetDay;
    setDayIds(ids);
    setState((current) => withTargetDay(current, targetDay, nowMs));
    setStatus('loading');

    try {
      const snapshot = await loadSelectionSnapshot(dayId);

      if (requestRef.current !== request) {
        return;
      }

      setState((current) =>
        withExportClipFormats(
          withExportClips(withTargetDay(current, targetDay, nowMs), snapshot.clips),
          snapshot.formats,
        ),
      );
      setStatus('ready');
    } catch {
      if (requestRef.current !== request) {
        return;
      }

      setStatus('error');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(targetDayRef.current);
      void cleanupWhenIdle();
    }, [load]),
  );

  useEffect(() => {
    if (!runActive) {
      return;
    }

    setClockMs(readLocalNow());

    const handle = setInterval(() => setClockMs(readLocalNow()), 500);

    return () => clearInterval(handle);
  }, [runActive]);

  const choiceState = readChoiceState(state);
  const summary = summarizeSelection(state.clips, state.selectedIds);
  const selectedMix = describeClipMix(readSelectedClips(state));
  const allSelected = readAllSelected(state);
  const request = readExportRequest(state);
  const canExport = status === 'ready' && canStartExport(request);
  const targetDayLabel =
    TARGET_DAY_OPTIONS.find((option) => option.key === state.targetDay)?.label ?? '';

  const handleChangeTargetDay = useCallback(
    (targetDay: TargetDayOffset) => {
      if (status === 'loading') {
        return;
      }

      void load(targetDay);
    },
    [load, status],
  );

  const handleToggleClip = useCallback((clip: SelectionClip) => {
    setState((current) => withToggleClip(current, clip.id));
  }, []);

  const handleFormatChange = useCallback(
    (field: keyof ExportFormatDraft, key: ExportFormatDraft[keyof ExportFormatDraft]) => {
      setState((current) => withFormatChoice(current, field, key));
    },
    [],
  );

  const handleConfirmExport = useCallback(() => {
    setConfirmVisible(false);

    const next = readRunRequest(state, getTextOverlaySettings());

    if (next === null || !canStartExport(next.selection)) {
      Alert.alert('書き出せません', EXPORT_EMPTY_SELECTION_NOTICE);

      return;
    }

    setClockMs(readLocalNow());
    getExportRunner().begin(next);
  }, [state.clips, state.dayId, state.format, state.selectedIds]);

  const handleCloseRun = useCallback(() => {
    getExportRunner().reset();
  }, []);

  const handleSaveRun = useCallback(() => {
    if (run.phase !== 'succeeded') {
      return;
    }

    const save = readSaveFileFn();

    if (save === null) {
      Alert.alert('保存できません', EXPORT_SAVE_UNLINKED_NOTICE);

      return;
    }

    const active = getExportRunner();
    const fileName = buildExportSaveFileName(run.request.selection.dayId);

    active.startSave();

    void runExportSave(save, run.result.outputPath, fileName).then((outcome) => {
      active.endSave(outcome);
    });
  }, [run]);

  const handleModalAction = useCallback(
    (action: ExportModalAction) => {
      if (action === 'cancel') {
        setCancelConfirmVisible(true);

        return;
      }

      if (action === 'retry') {
        setClockMs(readLocalNow());
        getExportRunner().retry();

        return;
      }

      if (action === 'save') {
        handleSaveRun();

        return;
      }

      handleCloseRun();
    },
    [handleCloseRun, handleSaveRun],
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <HeaderBar title="書き出し" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <SectionCard icon={CalendarDays} title="対象日">
          <TargetDaySelector
            value={state.targetDay}
            dayIds={dayIds}
            onChange={handleChangeTargetDay}
          />
          <Text style={styles.sectionNote}>
            {targetDayLabel}（{formatDayLabel(state.dayId)}）の録画を撮影時刻の昇順で結合します。
          </Text>
        </SectionCard>

        <SectionCard icon={Film} title="クリップ">
          {status === 'ready' && state.clips.length === 0 ? (
            <Text style={styles.sectionNote}>{EXPORT_EMPTY_DAY_NOTICE}</Text>
          ) : null}
          {status === 'ready' && state.clips.length > 0 ? (
            <>
              <View style={styles.bulkRow}>
                <SecondaryButton
                  label="全選択"
                  onPress={() => setState((current) => withSelectAll(current))}
                  disabled={allSelected}
                  style={styles.bulkButton}
                  textStyle={styles.bulkText}
                />
                <SecondaryButton
                  label="全解除"
                  onPress={() => setState((current) => withSelectNone(current))}
                  disabled={choiceState.selectionCount === 0}
                  style={styles.bulkButton}
                  textStyle={styles.bulkText}
                />
              </View>
              <View style={styles.summary}>
                <View style={styles.summaryRow}>
                  <View style={styles.summaryItem}>
                    <Text style={styles.summaryLabel}>選択</Text>
                    <Text style={styles.summaryValue}>{summary.selectedCount}件</Text>
                  </View>
                  <View style={styles.summaryItem}>
                    <Text style={styles.summaryLabel}>合計時間</Text>
                    <Text style={styles.summaryValue}>
                      {formatExportDuration(summary.totalDurationMs)}
                    </Text>
                  </View>
                </View>
                <View style={styles.summaryBreakdown}>
                  <Text style={styles.summaryLabel}>解像度の内訳</Text>
                  <Text style={styles.summaryBreakdownValue}>
                    {summary.resolutionBreakdownLabel}
                  </Text>
                </View>
              </View>
              <View style={styles.clipList}>
                {state.clips.map((clip, index) => (
                  <ExportClipRow
                    key={clip.id}
                    clip={clip}
                    index={index}
                    total={state.clips.length}
                    selected={state.selectedIds.includes(clip.id)}
                    onToggle={() => handleToggleClip(clip)}
                  />
                ))}
              </View>
            </>
          ) : null}
          <LoadState status={status} onRetry={() => void load(state.targetDay)} />
        </SectionCard>

        <SectionCard icon={Ratio} title="解像度">
          <ChoiceGroup
            label="出力の解像度"
            options={choiceState.resolutionOptions}
            value={state.format.resolution}
            onChange={(key) => handleFormatChange('resolution', key)}
          />
        </SectionCard>

        <SectionCard icon={Gauge} title="フレームレート">
          <ChoiceGroup
            label="出力のフレームレート"
            options={choiceState.frameRateOptions}
            value={state.format.frameRate}
            onChange={(key) => handleFormatChange('frameRate', key)}
          />
        </SectionCard>

        <SectionCard icon={Layers} title="選択の内訳">
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>解像度</Text>
            <Text style={styles.detailValue}>
              {selectedMix.resolutionLabel}
              {selectedMix.resolutionMixed ? '（混在）' : ''}
            </Text>
          </View>
          <Divider />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>フレームレート</Text>
            <Text style={styles.detailValue}>
              {selectedMix.frameRateLabel}
              {selectedMix.frameRateMixed ? '（混在）' : ''}
            </Text>
          </View>
          <Divider />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>この日のクリップ</Text>
            <Text style={styles.detailValue}>{state.clips.length}件</Text>
          </View>
        </SectionCard>

        <View style={styles.footer}>
          <PrimaryButton
            label="書き出す"
            icon={Download}
            disabled={!canExport || runActive}
            onPress={() => setConfirmVisible(true)}
          />
          <Text style={styles.footerNote}>
            {runActive
              ? '書き出しの進捗はモーダルで確認できます。'
              : canExport
                ? `${summary.selectedCount}件を1本に結合します。`
                : EXPORT_EMPTY_SELECTION_NOTICE}
          </Text>
        </View>
      </ScrollView>
      <ConfirmModal
        visible={confirmVisible}
        title="書き出しますか？"
        message={request === null ? '' : buildExportConfirmMessage(request)}
        confirmLabel="開始する"
        onCancel={() => setConfirmVisible(false)}
        onConfirm={handleConfirmExport}
      />
      <ExportProgressModal view={modalView} onAction={handleModalAction} />
      <ConfirmModal
        visible={cancelConfirmVisible}
        title="書き出しを中止しますか？"
        message="ここまでの変換は破棄されます。完成した動画と録画クリップは残ります。"
        cancelLabel="続ける"
        confirmLabel="中止する"
        confirmTone="danger"
        onCancel={() => setCancelConfirmVisible(false)}
        onConfirm={() => {
          setCancelConfirmVisible(false);
          getExportRunner().cancel();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: neo.canvas,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 22,
  },
  card: {
    padding: 16,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_CARD,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 12,
  },
  cardIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: neo.sun,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 3,
    boxShadow: SHADOW_STICKER,
  },
  cardTitle: {
    fontSize: 18,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  cardBody: {
    gap: 0,
  },
  divider: {
    height: 2,
    backgroundColor: neo.surfaceMuted,
  },
  sectionNote: {
    marginTop: 8,
    fontSize: 12,
    lineHeight: 18,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  bulkRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
  },
  bulkButton: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 8,
  },
  bulkText: {
    fontSize: 14,
  },
  summary: {
    gap: 10,
    marginTop: 12,
    padding: 12,
    backgroundColor: neo.surfaceMuted,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 16,
  },
  summaryItem: {
    flex: 1,
    gap: 2,
  },
  summaryLabel: {
    fontSize: 11,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  summaryValue: {
    fontSize: 20,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    fontVariant: ['tabular-nums'],
  },
  summaryBreakdown: {
    gap: 2,
  },
  summaryBreakdownValue: {
    fontSize: 13,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  clipList: {
    gap: 10,
    marginTop: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
  },
  detailLabel: {
    flexShrink: 1,
    fontSize: 14,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  detailValue: {
    flexShrink: 1,
    fontSize: 14,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    textAlign: 'right',
  },
  footer: {
    gap: 10,
    paddingTop: 4,
  },
  footerNote: {
    fontSize: 12,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
    textAlign: 'center',
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 24,
  },
  stateText: {
    fontSize: 16,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
    textAlign: 'center',
  },
  stateBody: {
    fontSize: 14,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
    textAlign: 'center',
  },
  stateButton: {
    minWidth: 160,
  },
});
