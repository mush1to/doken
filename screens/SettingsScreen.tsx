import type { ReactNode } from 'react';
import type { AppSettings, TextOverlayFont } from '../types/settings';
import type { SettingsStepperField, StepDirection } from '../settings/settingsDraft';
import type { NavigationAction } from '@react-navigation/native';

import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Bell from 'lucide-react-native/icons/bell';
import Save from 'lucide-react-native/icons/save';
import Type from 'lucide-react-native/icons/type';
import type { LucideIcon } from 'lucide-react-native';
import ConfirmModal from '../components/ConfirmModal';
import FontSelector from '../components/settings/FontSelector';
import NumberStepper from '../components/settings/NumberStepper';
import SettingsPreview from '../components/settings/SettingsPreview';
import ToggleRow from '../components/settings/ToggleRow';
import HeaderBar from '../components/ui/HeaderBar';
import PrimaryButton from '../components/ui/PrimaryButton';
import {
  canSaveAppSettings,
  formatQuietHour,
  stepAppSettingsField,
  TEXT_OVERLAY_NUMBER_LIMITS,
  withHourlyEnabled,
  withQuietHoursEnabled,
  withTextOverlayFont,
} from '../settings/settingsDraft';
import { getAppSettings, setAppSettings } from '../storage/settings';
import { neo } from '../theme/colors';
import { SHADOW_CARD, SHADOW_STICKER } from '../theme/shadows';
import type { ScreenProps } from '../types/navigation';

const TIME_FONT_SIZE_LIMIT = TEXT_OVERLAY_NUMBER_LIMITS.timeFontSize;
const COMMENT_FONT_SIZE_LIMIT = TEXT_OVERLAY_NUMBER_LIMITS.commentFontSize;
const TEXT_GAP_LIMIT = TEXT_OVERLAY_NUMBER_LIMITS.textGap;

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

export default function SettingsScreen({ navigation }: ScreenProps<'Settings'>) {
  const insets = useSafeAreaInsets();
  const [saved, setSaved] = useState<AppSettings>(getAppSettings);
  const [draft, setDraft] = useState<AppSettings>(saved);
  const [saveConfirmVisible, setSaveConfirmVisible] = useState(false);
  const [discardConfirmVisible, setDiscardConfirmVisible] = useState(false);
  const [pendingAction, setPendingAction] = useState<NavigationAction | null>(null);

  const canSave = canSaveAppSettings(saved, draft);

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
      setSaved(next);
    } catch {
      Alert.alert('設定を保存できませんでした', '時間をおいてもう一度お試しください。');
    }
  }, [draft]);

  const handleCancelDiscard = useCallback(() => {
    setPendingAction(null);
    setDiscardConfirmVisible(false);
  }, []);

  const handleConfirmDiscard = useCallback(() => {
    setDraft(saved);
    setDiscardConfirmVisible(false);
  }, [saved]);

  const quietDisabled = !draft.notifications.quietHoursEnabled;
  const textOverlay = draft.textOverlay;
  const quietStart = draft.notifications.quietHoursStartHour;
  const quietEnd = draft.notifications.quietHoursEndHour;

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
          <ToggleRow
            label="毎時通知"
            description="1時間ごとに撮影を促す通知を受け取ります。"
            value={draft.notifications.hourlyEnabled}
            onChange={handleToggleHourly}
          />
          <Divider />
          <ToggleRow
            label="おやすみ時間"
            description="設定した時間帯は通知を配信しません。"
            value={draft.notifications.quietHoursEnabled}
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
          <Text style={styles.sectionNote}>
            通知の配信予約と権限の要求はこの画面では行いません。設定値のみを保存します。
          </Text>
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
        message="文字設定は次の撮影から反映されます。通知の配信予約はまだ行われません。"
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
    fontFamily: 'FORMUDPGothic-Bold',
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
    fontFamily: 'FORMUDPGothic-Bold',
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
    fontFamily: 'FORMUDPGothic-Bold',
  },
  cardBody: {
    gap: 0,
  },
  divider: {
    height: 2,
    backgroundColor: neo.surfaceMuted,
  },
  sectionNote: {
    marginTop: 12,
    fontSize: 12,
    lineHeight: 18,
    color: neo.inkMuted,
    fontFamily: 'FORMUDPGothic-Regular',
  },
  footer: {
    gap: 10,
    paddingTop: 4,
  },
  footerNote: {
    fontSize: 12,
    color: neo.inkMuted,
    fontFamily: 'FORMUDPGothic-Regular',
    textAlign: 'center',
  },
});
