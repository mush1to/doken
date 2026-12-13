import type { SelectionClip, TargetDayOffset } from '../export/exportTypes';
import type { ExportFormatDraft } from '../export/exportChoices';
import type { ExportModalAction } from '../export/exportProgressCopy';

import { useCallback, useEffect, useState } from 'react';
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
import Ratio from 'lucide-react-native/icons/ratio';
import ChoiceGroup from '../components/export/ChoiceGroup';
import ExportClipRow from '../components/export/ExportClipRow';
import ExportProgressModal from '../components/export/ExportProgressModal';
import TargetDaySelector from '../components/export/TargetDaySelector';
import ConfirmModal from '../components/ConfirmModal';
import HeaderBar from '../components/ui/HeaderBar';
import { SectionCard } from '../components/ui/SectionCard';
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
import {
  createExportScreenState,
  readAllVisibleSelected,
  readChoiceState,
  readEffectiveFormat,
  readExportRequest,
  readRunRequest,
  readTargetDayIds,
  readVisibleClips,
  readVisibleSelectionCount,
  withBaseDay,
  withClearVisible,
  withExportSnapshot,
  withFormatChoice,
  withSelectVisible,
  withTargetDay,
  withToggleClip,
  type ExportScreenState,
} from '../export/exportScreenState';
import { isRunActive } from '../export/exportRunState';
import { resolveExportModalView } from '../export/exportProgressCopy';
import { EXPORT_SAVE_UNLINKED_NOTICE } from '../export/exportSave';
import { readSaveFileFn } from '../export/exportSaveNative';
import { buildExportSaveFileName, runExportSave } from '../export/exportSave';
import { summarizeSelection } from '../export/exportSelection';
import { useExportAppState } from '../export/useExportAppState';
import { useLoadStatus, type LoadStatus } from '../hooks/useLoadStatus';
import { cleanupWhenIdle } from '../export/exportStartup';
import { getExportRunner } from '../export/exportRunnerInstance';
import { useExportRun } from '../export/useExportRun';
import { getTextOverlaySettings } from '../storage/settings';
import { neo } from '../theme/colors';
import type { ScreenProps } from '../types/navigation';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../theme/fonts';
import { RETRY_LATER_NOTICE } from '../utils/notices';

const readLocalNowMs = () => Date.now();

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

export default function ExportScreen({ navigation, route }: ScreenProps<'Export'>) {
  useExportAppState();

  const { dayId: baseDayId } = route.params;
  const insets = useSafeAreaInsets();
  const { status, claimRequest, isCurrentRequest, markLoading, markReady, markError } =
    useLoadStatus();
  const [state, setState] = useState<ExportScreenState>(() => createExportScreenState(baseDayId));
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [cancelConfirmVisible, setCancelConfirmVisible] = useState(false);
  const [clockMs, setClockMs] = useState(readLocalNowMs);
  const run = useExportRun();
  const runActive = isRunActive(run);
  const modalView = resolveExportModalView(run, clockMs);

  const load = useCallback(async () => {
    const request = claimRequest();

    setState((current) => withBaseDay(current, baseDayId));
    markLoading();

    try {
      const snapshot = await loadSelectionSnapshot(baseDayId);

      if (!isCurrentRequest(request)) {
        return;
      }

      setState((current) => withExportSnapshot(withBaseDay(current, baseDayId), snapshot));
      markReady();
    } catch {
      if (!isCurrentRequest(request)) {
        return;
      }

      markError();
    }
  }, [baseDayId, claimRequest, isCurrentRequest, markLoading, markReady, markError]);

  useFocusEffect(
    useCallback(() => {
      void load();
      void cleanupWhenIdle();
    }, [load]),
  );

  useEffect(() => {
    if (!runActive) {
      return undefined;
    }

    setClockMs(readLocalNowMs());

    const handle = setInterval(() => setClockMs(readLocalNowMs()), 500);

    return () => clearInterval(handle);
  }, [runActive]);

  const choiceState = readChoiceState(state);
  const format = readEffectiveFormat(state);
  const summary = summarizeSelection(state.clips, state.selectedIds);
  const dayIds = readTargetDayIds(state);
  const visibleClips = readVisibleClips(state);
  const allVisibleSelected = readAllVisibleSelected(state);
  const visibleSelectionCount = readVisibleSelectionCount(state);
  const request = readExportRequest(state);
  const canExport = status === 'ready' && canStartExport(request);

  const handleChangeTargetDay = useCallback((targetDay: TargetDayOffset) => {
    setState((current) => withTargetDay(current, targetDay));
  }, []);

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

    setClockMs(readLocalNowMs());
    getExportRunner().begin(next);
  }, [state]);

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
        setClockMs(readLocalNowMs());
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
        </SectionCard>

        <SectionCard icon={Film} title="クリップ">
          {status === 'ready' && visibleClips.length === 0 ? (
            <Text style={styles.sectionNote}>{EXPORT_EMPTY_DAY_NOTICE}</Text>
          ) : null}
          {status === 'ready' && visibleClips.length > 0 ? (
            <>
              <View style={styles.bulkRow}>
                <SecondaryButton
                  label="全選択"
                  onPress={() => setState((current) => withSelectVisible(current))}
                  disabled={allVisibleSelected}
                  style={styles.bulkButton}
                  textStyle={styles.bulkText}
                />
                <SecondaryButton
                  label="全解除"
                  onPress={() => setState((current) => withClearVisible(current))}
                  disabled={visibleSelectionCount === 0}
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
              </View>
              <View style={styles.clipList}>
                {visibleClips.map((clip, index) => (
                  <ExportClipRow
                    key={clip.id}
                    clip={clip}
                    index={index}
                    total={visibleClips.length}
                    selected={state.selectedIds.includes(clip.id)}
                    onToggle={() => handleToggleClip(clip)}
                  />
                ))}
              </View>
            </>
          ) : null}
          <LoadState status={status} onRetry={() => void load()} />
        </SectionCard>

        <SectionCard icon={Ratio} title="解像度">
          <ChoiceGroup
            accessibilityName="出力の解像度"
            options={choiceState.resolutionOptions}
            value={format.resolution}
            onChange={(key) => handleFormatChange('resolution', key)}
          />
        </SectionCard>

        <SectionCard icon={Gauge} title="フレームレート">
          <ChoiceGroup
            accessibilityName="出力のフレームレート"
            options={choiceState.frameRateOptions}
            value={format.frameRate}
            onChange={(key) => handleFormatChange('frameRate', key)}
          />
        </SectionCard>

        <View style={styles.footer}>
          <PrimaryButton
            label="書き出す"
            icon={Download}
            disabled={!canExport || runActive}
            onPress={() => setConfirmVisible(true)}
          />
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
  clipList: {
    gap: 10,
    marginTop: 12,
  },
  footer: {
    paddingTop: 4,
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
