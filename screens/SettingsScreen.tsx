import type { AppSettings, NotificationSettings, TextOverlayFont } from '../types/settings';
import type { SettingsStepperField, StepDirection } from '../settings/settingsDraft';
import type { NavigationAction } from '@react-navigation/native';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, usePreventRemove } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Bell from 'lucide-react-native/icons/bell';
import Database from 'lucide-react-native/icons/database';
import Download from 'lucide-react-native/icons/download';
import Save from 'lucide-react-native/icons/save';
import Type from 'lucide-react-native/icons/type';
import Upload from 'lucide-react-native/icons/upload';
import ConfirmModal from '../components/ConfirmModal';
import DataActionRow from '../components/settings/DataActionRow';
import FontSelector from '../components/settings/FontSelector';
import NumberStepper from '../components/settings/NumberStepper';
import SettingsPreview from '../components/settings/SettingsPreview';
import ToggleRow from '../components/settings/ToggleRow';
import HeaderBar from '../components/ui/HeaderBar';
import { Divider, SectionCard } from '../components/ui/SectionCard';
import PrimaryButton from '../components/ui/PrimaryButton';
import SecondaryButton from '../components/ui/SecondaryButton';
import { useNotificationPermission } from '../hooks/useNotificationPermission';
import { requestHourlyNotificationSync } from '../notifications/hourlyNotifications';
import { subscribeNotificationSettingsChange } from '../notifications/settingsSignal';
import {
  readDokenSaveFn,
  runDokenExportFlow,
  runDokenImportFlow,
} from '../settings/dokenData';
import {
  DOKEN_SAVE_UNLINKED_NOTICE,
  describeDokenDataStatus,
  type DokenDataMode,
} from '../settings/dokenDataCopy';
import {
  notificationPermissionActionLabel,
  notificationPermissionMessage,
  notificationSaveMessage,
  notificationToggleAccessibilityLabel,
  resolveNotificationPermissionDisplay,
} from '../settings/notificationCopy';
import { TEXT_OVERLAY_NUMBER_LIMITS } from '../settings/settingsRules';
import {
  areAppSettingsEqual,
  canSaveAppSettings,
  formatQuietHour,
  stepAppSettingsField,
  withHourlyEnabled,
  withNotificationSettings,
  withQuietHoursEnabled,
  withTextOverlayFont,
} from '../settings/settingsDraft';
import { getAppSettings, setAppSettings } from '../storage/settings';
import { neo } from '../theme/colors';
import { SHADOW_STICKER } from '../theme/shadows';
import type { ScreenProps } from '../types/navigation';
import { FORM_UDP_GOTHIC_BOLD, FORM_UDP_GOTHIC_REGULAR } from '../theme/fonts';
import { RETRY_LATER_NOTICE } from '../utils/notices';

const TIME_FONT_SIZE_LIMIT = TEXT_OVERLAY_NUMBER_LIMITS.timeFontSize;
const COMMENT_FONT_SIZE_LIMIT = TEXT_OVERLAY_NUMBER_LIMITS.commentFontSize;
const TEXT_GAP_LIMIT = TEXT_OVERLAY_NUMBER_LIMITS.textGap;

export default function SettingsScreen({ navigation }: ScreenProps<'Settings'>) {
  const insets = useSafeAreaInsets();
  const [saved, setSaved] = useState<AppSettings>(getAppSettings);
  const [draft, setDraft] = useState<AppSettings>(saved);
  const [saveConfirmVisible, setSaveConfirmVisible] = useState(false);
  const [discardConfirmVisible, setDiscardConfirmVisible] = useState(false);
  const [pendingAction, setPendingAction] = useState<NavigationAction | null>(null);
  const [dataMode, setDataMode] = useState<DokenDataMode>('idle');
  const [dataPercent, setDataPercent] = useState(0);
  const [importConfirmVisible, setImportConfirmVisible] = useState(false);
  const dataRunningRef = useRef(false);
  const {
    status: notificationStatus,
    refresh: refreshNotificationPermission,
    request: requestNotificationAccess,
  } = useNotificationPermission();
  const notificationDisplay = resolveNotificationPermissionDisplay(notificationStatus);
  const notificationMessage = notificationPermissionMessage(notificationDisplay);
  const notificationActionLabel = notificationPermissionActionLabel(notificationDisplay);

  const canSave = canSaveAppSettings(saved, draft);
  const savedRef = useRef(saved);
  const draftRef = useRef(draft);

  savedRef.current = saved;
  draftRef.current = draft;

  const applySavedSettings = useCallback((next: AppSettings) => {
    if (areAppSettingsEqual(savedRef.current, next)) {
      return;
    }

    const wasDirty = canSaveAppSettings(savedRef.current, draftRef.current);

    savedRef.current = next;
    setSaved(next);

    if (wasDirty) {
      return;
    }

    draftRef.current = next;
    setDraft(next);
  }, []);

  const applyNotificationSettings = useCallback((notifications: NotificationSettings) => {
    const nextSaved = withNotificationSettings(savedRef.current, notifications);
    const nextDraft = withNotificationSettings(draftRef.current, notifications);

    savedRef.current = nextSaved;
    draftRef.current = nextDraft;
    setSaved(nextSaved);
    setDraft(nextDraft);
  }, []);

  useFocusEffect(
    useCallback(() => {
      applySavedSettings(getAppSettings());
      void refreshNotificationPermission();
    }, [applySavedSettings, refreshNotificationPermission]),
  );

  useEffect(
    () => subscribeNotificationSettingsChange(applyNotificationSettings),
    [applyNotificationSettings],
  );

  usePreventRemove(canSave, ({ data }) => {
    setPendingAction(data.action);
    setDiscardConfirmVisible(true);
  });

  useEffect(() => {
    if (pendingAction === null || canSave) {
      return;
    }

    setPendingAction(null);
    navigation.dispatch(pendingAction);
  }, [canSave, navigation, pendingAction]);

  const handleChangeTimeFont = useCallback((font: TextOverlayFont) => {
    setDraft((current) => withTextOverlayFont(current, 'time', font));
  }, []);

  const handleChangeCommentFont = useCallback((font: TextOverlayFont) => {
    setDraft((current) => withTextOverlayFont(current, 'comment', font));
  }, []);

  const handleStepField = useCallback(
    (field: SettingsStepperField, direction: StepDirection) => {
      setDraft((current) => stepAppSettingsField(current, field, direction));
    },
    [],
  );

  const handleToggleHourly = useCallback((enabled: boolean) => {
    setDraft((current) => withHourlyEnabled(current, enabled));
  }, []);

  const handleToggleQuietHours = useCallback((enabled: boolean) => {
    setDraft((current) => withQuietHoursEnabled(current, enabled));
  }, []);

  const handleRequestSave = useCallback(() => {
    if (canSave) {
      setSaveConfirmVisible(true);
    }
  }, [canSave]);

  const handleConfirmSave = useCallback(() => {
    const next = {
      textOverlay: { ...draft.textOverlay },
      notifications: { ...draft.notifications },
    };

    setSaveConfirmVisible(false);

    try {
      setAppSettings(next);
      savedRef.current = next;
      draftRef.current = next;
      setSaved(next);
      setDraft(next);
      void requestHourlyNotificationSync().catch(() => {
        Alert.alert('通知を予約できませんでした', RETRY_LATER_NOTICE);
      });
    } catch {
      Alert.alert('設定を保存できませんでした', RETRY_LATER_NOTICE);
    }
  }, [draft]);

  const handleRequestNotificationAccess = useCallback(() => {
    requestNotificationAccess().catch(() => {
      Alert.alert('通知を許可できませんでした', RETRY_LATER_NOTICE);
    });
  }, [requestNotificationAccess]);

  const runDokenExport = useCallback(async () => {
    if (dataRunningRef.current) {
      return;
    }

    const save = readDokenSaveFn();

    if (save === null) {
      Alert.alert('保存できませんでした', DOKEN_SAVE_UNLINKED_NOTICE);
      return;
    }

    dataRunningRef.current = true;

    await runDokenExportFlow(save, {
      onMode: setDataMode,
      onPercent: setDataPercent,
      onAlert: (title, message) => Alert.alert(title, message),
      release: () => {
        dataRunningRef.current = false;
      },
    });
  }, []);

  const runDokenImport = useCallback(async () => {
    if (dataRunningRef.current) {
      return;
    }

    dataRunningRef.current = true;

    await runDokenImportFlow({
      onMode: setDataMode,
      onPercent: setDataPercent,
      onAlert: (title, message) => Alert.alert(title, message),
      release: () => {
        dataRunningRef.current = false;
      },
    });
  }, []);

  const handleExportDoken = useCallback(() => {
    void runDokenExport();
  }, [runDokenExport]);

  const handleRequestImportDoken = useCallback(() => {
    if (dataRunningRef.current) {
      return;
    }

    setImportConfirmVisible(true);
  }, []);

  const handleConfirmImportDoken = useCallback(() => {
    setImportConfirmVisible(false);
    void runDokenImport();
  }, [runDokenImport]);

  const handleCancelDiscard = useCallback(() => {
    setPendingAction(null);
    setDiscardConfirmVisible(false);
  }, []);

  const handleConfirmDiscard = useCallback(() => {
    draftRef.current = savedRef.current;
    setDraft(savedRef.current);
    setDiscardConfirmVisible(false);
  }, []);

  const notificationDenied = notificationDisplay !== 'granted';
  const hourlyValue = draft.notifications.hourlyEnabled;
  const quietHoursValue = draft.notifications.quietHoursEnabled;
  const quietDisabled = !quietHoursValue || notificationDenied;
  const textOverlay = draft.textOverlay;
  const quietStart = draft.notifications.quietHoursStartHour;
  const quietEnd = draft.notifications.quietHoursEndHour;
  const dataBusy = dataMode !== 'idle';
  const dataStatus = describeDokenDataStatus(dataMode, dataPercent);
  const dataProgressVisible = dataMode === 'exporting' || dataMode === 'importing';

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <HeaderBar title="設定" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            文字設定は保存後の次の撮影から反映されます。録画中のクリップには適用されません。
          </Text>
        </View>

        <View style={styles.previewCard}>
          <Text style={styles.previewTitle}>プレビュー</Text>
          <SettingsPreview settings={textOverlay} />
        </View>

        <SectionCard icon={Type} title="時刻の文字">
          <FontSelector
            label="時刻"
            value={textOverlay.timeFont}
            onChange={handleChangeTimeFont}
          />
          <Divider />
          <NumberStepper
            label="文字サイズ"
            accessibilityName="時刻の文字サイズ"
            value={String(textOverlay.timeFontSize)}
            canDecrease={textOverlay.timeFontSize > TIME_FONT_SIZE_LIMIT.min}
            canIncrease={textOverlay.timeFontSize < TIME_FONT_SIZE_LIMIT.max}
            onDecrease={() => handleStepField('timeFontSize', -1)}
            onIncrease={() => handleStepField('timeFontSize', 1)}
          />
        </SectionCard>

        <SectionCard icon={Type} title="コメントの文字">
          <FontSelector
            label="コメント"
            value={textOverlay.commentFont}
            onChange={handleChangeCommentFont}
          />
          <Divider />
          <NumberStepper
            label="文字サイズ"
            accessibilityName="コメントの文字サイズ"
            value={String(textOverlay.commentFontSize)}
            canDecrease={textOverlay.commentFontSize > COMMENT_FONT_SIZE_LIMIT.min}
            canIncrease={textOverlay.commentFontSize < COMMENT_FONT_SIZE_LIMIT.max}
            onDecrease={() => handleStepField('commentFontSize', -1)}
            onIncrease={() => handleStepField('commentFontSize', 1)}
          />
          <Divider />
          <NumberStepper
            label="間隔"
            accessibilityName="コメントの間隔"
            value={String(textOverlay.textGap)}
            canDecrease={textOverlay.textGap > TEXT_GAP_LIMIT.min}
            canIncrease={textOverlay.textGap < TEXT_GAP_LIMIT.max}
            onDecrease={() => handleStepField('textGap', -1)}
            onIncrease={() => handleStepField('textGap', 1)}
          />
        </SectionCard>

        <SectionCard icon={Bell} title="通知">
          {notificationMessage === null ? null : (
            <View style={styles.permissionNotice}>
              <Text style={styles.permissionText}>{notificationMessage}</Text>
              {notificationActionLabel === null ? null : (
                <SecondaryButton
                  label={notificationActionLabel}
                  onPress={handleRequestNotificationAccess}
                />
              )}
            </View>
          )}
          <ToggleRow
            label="毎時通知"
            accessibilityLabel={notificationToggleAccessibilityLabel(
              '毎時通知',
              notificationDenied,
            )}
            description={
              notificationDenied
                ? '通知を許可すると、毎時00分に撮影を促す通知を予約します。'
                : '1時間ごとに撮影を促す通知を受け取ります。'
            }
            value={hourlyValue}
            disabled={notificationDenied}
            onChange={handleToggleHourly}
          />
          <Divider />
          <ToggleRow
            label="おやすみ時間"
            accessibilityLabel={notificationToggleAccessibilityLabel(
              'おやすみ時間',
              notificationDenied,
            )}
            description={
              notificationDenied
                ? '通知を許可すると利用できます。設定した時間帯は通知を配信しません。'
                : '設定した時間帯は通知を配信しません。'
            }
            value={quietHoursValue}
            disabled={notificationDenied}
            onChange={handleToggleQuietHours}
          />
          <NumberStepper
            label="開始"
            accessibilityName="おやすみ時間の開始"
            value={formatQuietHour(quietStart)}
            canDecrease={!quietDisabled}
            canIncrease={!quietDisabled}
            disabled={quietDisabled}
            onDecrease={() => handleStepField('quietHoursStartHour', -1)}
            onIncrease={() => handleStepField('quietHoursStartHour', 1)}
          />
          <NumberStepper
            label="終了"
            accessibilityName="おやすみ時間の終了"
            value={formatQuietHour(quietEnd)}
            canDecrease={!quietDisabled}
            canIncrease={!quietDisabled}
            disabled={quietDisabled}
            onDecrease={() => handleStepField('quietHoursEndHour', -1)}
            onIncrease={() => handleStepField('quietHoursEndHour', 1)}
          />
          <Text style={styles.sectionNote}>おやすみ時間の開始と終了は、その時刻も停止に含みます。</Text>
        </SectionCard>

        <SectionCard icon={Database} title="データ">
          <DataActionRow
            icon={Upload}
            label="書き出す"
            description="すべての日付と動画を1つの .doken ファイルにまとめます。"
            disabled={dataBusy}
            onPress={handleExportDoken}
          />
          <Divider />
          <DataActionRow
            icon={Download}
            label="取り込む"
            description=".doken ファイルを選び、未登録の日付と動画を追加します。"
            disabled={dataBusy}
            onPress={handleRequestImportDoken}
          />
          {dataStatus === null ? null : (
            <>
              <Divider />
              <View style={styles.dataStatus}>
                <Text style={styles.dataStatusText}>{dataStatus}</Text>
                {dataProgressVisible ? (
                  <View style={styles.dataProgressTrack}>
                    <View
                      style={[styles.dataProgressFill, { width: `${dataPercent}%` as const }]}
                    />
                  </View>
                ) : null}
              </View>
            </>
          )}
        </SectionCard>

        <View style={styles.footer}>
          <PrimaryButton label="保存" icon={Save} disabled={!canSave} onPress={handleRequestSave} />
          <Text style={styles.footerNote}>
            {canSave ? '未保存の変更があります。' : '保存済みです。'}
          </Text>
        </View>
      </ScrollView>
      <ConfirmModal
        visible={saveConfirmVisible}
        title="設定を保存しますか？"
        message={notificationSaveMessage(notificationDisplay)}
        confirmLabel="保存"
        onCancel={() => setSaveConfirmVisible(false)}
        onConfirm={handleConfirmSave}
      />
      <ConfirmModal
        visible={discardConfirmVisible}
        title="変更を破棄しますか？"
        message="保存していない変更があります。破棄すると元の設定に戻ります。"
        cancelLabel="編集に戻る"
        confirmLabel="破棄"
        confirmTone="danger"
        onCancel={handleCancelDiscard}
        onConfirm={handleConfirmDiscard}
      />
      <ConfirmModal
        visible={importConfirmVisible}
        title="バックアップを読み込みますか？"
        message="既存のデータは残し、未登録の日付と動画だけを追加します。元に戻す操作はありません。"
        confirmLabel="読み込む"
        onCancel={() => setImportConfirmVisible(false)}
        onConfirm={handleConfirmImportDoken}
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
  notice: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: neo.sun,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
    boxShadow: SHADOW_STICKER,
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 20,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  previewCard: {
    gap: 12,
    padding: 16,
    backgroundColor: neo.surface,
    borderWidth: 3,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  previewTitle: {
    fontSize: 18,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  sectionNote: {
    marginTop: 12,
    fontSize: 12,
    lineHeight: 18,
    color: neo.inkMuted,
    fontFamily: FORM_UDP_GOTHIC_REGULAR,
  },
  dataStatus: {
    gap: 8,
    paddingVertical: 12,
  },
  dataStatusText: {
    fontSize: 13,
    lineHeight: 20,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
  },
  dataProgressTrack: {
    height: 10,
    backgroundColor: neo.surfaceMuted,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 6,
    overflow: 'hidden',
  },
  dataProgressFill: {
    height: '100%',
    backgroundColor: neo.mint,
  },
  permissionNotice: {
    gap: 10,
    marginTop: 12,
    padding: 12,
    backgroundColor: neo.surfaceMuted,
    borderWidth: 2,
    borderColor: neo.ink,
    borderRadius: 4,
  },
  permissionText: {
    fontSize: 13,
    lineHeight: 20,
    color: neo.ink,
    fontFamily: FORM_UDP_GOTHIC_BOLD,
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
});
