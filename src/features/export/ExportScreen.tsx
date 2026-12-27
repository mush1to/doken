import type { SelectionClip, TargetDayOffset } from './exportTypes';
import type { ExportFormatDraft } from './exportChoices';
import type { ExportModalAction } from './exportProgressCopy';

import { useCallback, useEffect, useState } from 'react';
import { Alert, BackHandler, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CalendarDays from 'lucide-react-native/icons/calendar-days';
import Clock from 'lucide-react-native/icons/clock';
import Download from 'lucide-react-native/icons/download';
import Film from 'lucide-react-native/icons/film';
import Gauge from 'lucide-react-native/icons/gauge';
import Ratio from 'lucide-react-native/icons/ratio';
import ChoiceGroup from './components/ChoiceGroup';
import ExportClipRow from './components/ExportClipRow';
import ExportProgressModal from './components/ExportProgressModal';
import ExportTimeSample from './components/ExportTimeSample';
import TargetDaySelector from './components/TargetDaySelector';
import ToggleRow from '../settings/components/ToggleRow';
import PreviewPlayer from '../dayDetail/components/PreviewPlayer';
import ConfirmModal from '../../shared/ui/ConfirmModal';
import HeaderBar from '../../shared/ui/HeaderBar';
import LoadState from '../../shared/ui/LoadState';
import { Divider, SectionCard } from '../../shared/ui/SectionCard';
import PrimaryButton from '../../shared/ui/PrimaryButton';
import SecondaryButton from '../../shared/ui/SecondaryButton';
import { canStartExport } from './exportChoices';
import {
  buildExportConfirmMessage,
  EXPORT_EMPTY_DAY_NOTICE,
  EXPORT_EMPTY_SELECTION_NOTICE,
  formatExportDuration,
} from './exportCopy';
import { loadSelectionSnapshot } from './exportData';
import {
  createExportScreenState,
  readExportScreenView,
  readRunRequest,
  readTargetDayIds,
  withBaseDay,
  withClearVisible,
  withExportSnapshot,
  withFormatChoice,
  withSelectVisible,
  withTargetDay,
  withToggleClip,
  type ExportScreenState,
} from './exportScreenState';
import { isRunActive, type ExportRunState } from './exportRunState';
import { resolveExportModalView } from './exportProgressCopy';
import { readSaveFileFn } from './exportSaveNative';
import { buildExportSaveFileName, runExportSave } from './exportSave';
import { useExportAppState } from './useExportAppState';
import { useLoadStatus } from '../../shared/hooks/useLoadStatus';
import { cleanupWhenIdle, prepareExportOnLaunch } from './exportStartup';
import { getExportRunner } from './exportRunnerInstance';
import { useExportRun } from './useExportRun';
import { removeFileQuietly } from '../../shared/storage/files';
import {
  getExportSettings,
  getTextOverlaySettings,
  setExportSettings,
} from '../../shared/storage/settings';
import { neo } from '../../shared/theme/colors';
import type { Recording } from '../../shared/db/daysRepository';
import type { ScreenProps } from '../../shared/types/navigation';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../../shared/theme/fonts';
import { CAPTION_TEXT_STYLE, MUTED_PANEL_STYLE } from '../../shared/theme/styles';
import { RETRY_LATER_NOTICE } from '../../shared/utils/notices';

const readLocalNowMs = () => Date.now();

export default function ExportScreen({ navigation, route }: ScreenProps<'Export'>) {
  useExportAppState();

  const { dayId: baseDayId } = route.params;
  const insets = useSafeAreaInsets();
  const { status, runLoad } = useLoadStatus();
  const [state, setState] = useState<ExportScreenState>(() => createExportScreenState(baseDayId));
  const [simpleTime, setSimpleTime] = useState(() => getExportSettings().simpleTime);
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [cancelConfirmVisible, setCancelConfirmVisible] = useState(false);
  const [clockMs, setClockMs] = useState(readLocalNowMs);
  const run = useExportRun();
  const runActive = isRunActive(run);
  const modalView = resolveExportModalView(run, clockMs);

  const load = useCallback(async () => {
    await runLoad({
      before: () => setState((current) => withBaseDay(current, baseDayId)),
      load: () => loadSelectionSnapshot(baseDayId),
      apply: (snapshot) => {
        setRecordings(snapshot.recordings);
        setState((current) => withExportSnapshot(withBaseDay(current, baseDayId), snapshot));
      },
    });
  }, [baseDayId, runLoad]);

  useFocusEffect(
    useCallback(() => {
      void load();
      void cleanupWhenIdle();
    }, [load]),
  );

  const playing =
    playerId === null ? null : (recordings.find((clip) => clip.id === playerId) ?? null);
  const isPlaying = playing !== null;

  useEffect(() => {
    if (!isPlaying) {
      return undefined;
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setPlayerId(null);

      return true;
    });

    return () => subscription.remove();
  }, [isPlaying]);

  useEffect(() => {
    if (!runActive) {
      return undefined;
    }

    setClockMs(readLocalNowMs());

    const handle = setInterval(() => setClockMs(readLocalNowMs()), 500);

    return () => clearInterval(handle);
  }, [runActive]);

  const {
    choiceState,
    effectiveFormat: format,
    summary,
    visibleClips,
    allVisibleSelected,
    visibleSelectionCount,
    request,
  } = readExportScreenView(state);
  const dayIds = readTargetDayIds(state);
  const canExport = status === 'ready' && canStartExport(request);

  const handleChangeTargetDay = useCallback((targetDay: TargetDayOffset) => {
    setState((current) => withTargetDay(current, targetDay));
  }, []);

  const handleToggleClip = useCallback((clip: SelectionClip) => {
    setState((current) => withToggleClip(current, clip.id));
  }, []);

  const handlePlayClip = useCallback((clip: SelectionClip) => {
    setPlayerId(clip.id);
  }, []);

  const handleClosePlayer = useCallback(() => {
    setPlayerId(null);
  }, []);

  const handleFormatChange = useCallback(
    (field: keyof ExportFormatDraft, key: ExportFormatDraft[keyof ExportFormatDraft]) => {
      setState((current) => withFormatChoice(current, field, key));
    },
    [],
  );

  const handleSimpleTimeChange = useCallback((value: boolean) => {
    setSimpleTime(value);
    setExportSettings({ simpleTime: value });
  }, []);

  const handleConfirmExport = useCallback(() => {
    setConfirmVisible(false);

    const next = readRunRequest(state, getTextOverlaySettings(), simpleTime);

    if (next === null || !canStartExport(next.selection)) {
      Alert.alert('書き出せません', EXPORT_EMPTY_SELECTION_NOTICE);

      return;
    }

    setClockMs(readLocalNowMs());

    void prepareExportOnLaunch().then(() => {
      getExportRunner().begin(next);
    });
  }, [state, simpleTime]);

  const handleCloseRun = useCallback(() => {
    getExportRunner().reset();
  }, []);

  const handleSaveRun = useCallback(() => {
    const succeededRun = run as Extract<ExportRunState, { phase: 'succeeded' }>;
    const active = getExportRunner();
    const fileName = buildExportSaveFileName(succeededRun.request.selection.dayId);

    active.startSave();

    void runExportSave(
      readSaveFileFn(),
      succeededRun.result.outputPath,
      fileName,
      removeFileQuietly,
    ).then((outcome) => {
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

        void prepareExportOnLaunch().then(() => {
          getExportRunner().retry();
        });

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

  if (playing !== null) {
    return (
      <PreviewPlayer
        clip={playing}
        settings={getTextOverlaySettings()}
        onClose={handleClosePlayer}
      />
    );
  }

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
                {visibleClips.map((clip) => (
                  <ExportClipRow
                    key={clip.id}
                    clip={clip}
                    selected={state.selectedIds.includes(clip.id)}
                    onToggle={() => handleToggleClip(clip)}
                    onPlay={() => handlePlayClip(clip)}
                  />
                ))}
              </View>
            </>
          ) : null}
          <LoadState
            status={status}
            onRetry={() => void load()}
            body={RETRY_LATER_NOTICE}
            style={styles.stateBox}
          />
        </SectionCard>

        <SectionCard icon={Clock} title="時刻">
          <ToggleRow
            label="シンプル"
            description="時・分を表示を切り替えます。"
            value={simpleTime}
            onChange={handleSimpleTimeChange}
          />
          <Divider />
          <ExportTimeSample simpleTime={simpleTime} settings={getTextOverlaySettings()} />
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
    ...CAPTION_TEXT_STYLE,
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
    ...MUTED_PANEL_STYLE,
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
    paddingVertical: 24,
  },
});
