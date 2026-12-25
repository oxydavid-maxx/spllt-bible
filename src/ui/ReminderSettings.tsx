import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TimeWheelPicker } from './TimeWheelPicker';
import { useState, type ReactNode } from 'react';
import { SettingGroup, SettingRow, SettingSwitch } from './SettingRows';
import { theme } from './Theme';
import { buildReminderSettingsModel, type ReminderSettingsModelInput } from './reminderSettingsModel';
export { buildReminderSettingsModel } from './reminderSettingsModel';

export function ReminderSettings({
  ready = true,
  error = null,
  saving = false,
  onRetry,
  readingEnabled,
  meetingEnabled,
  remoteDeliveryStatus,
  permission,
  onReadingChange,
  onMeetingChange,
  onOpenSettings,
  readingTime,
  meetingAdvanceMinutes,
  onReadingTimeChange,
  onMeetingAdvanceChange,
  showMeeting = true,
  children,
}: ReminderSettingsModelInput & {
  onReadingChange: (enabled: boolean) => void;
  onMeetingChange: (enabled: boolean) => void;
  onOpenSettings?: () => void;
  onRetry?: () => Promise<void>;
  onReadingTimeChange: (value: string) => void;
  onMeetingAdvanceChange: (value: number) => void;
  /** Compatibility rendering switch; the production account surface disables retired meeting reminders. */
  showMeeting?: boolean;
  /** 答題提醒, for a member who has it. */
  children?: ReactNode;
}) {
  const [retrying, setRetrying] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const model = buildReminderSettingsModel({ ready, error, saving, readingEnabled, meetingEnabled, remoteDeliveryStatus, permission, readingTime, meetingAdvanceMinutes });
  return (
    <View accessibilityLabel="提醒設定">
      <SettingGroup title="提醒">
        {ready && !error && !saving ? null : <View style={styles.state}><Text accessibilityLabel="提醒設定狀態" accessibilityLiveRegion="polite" accessibilityRole={error ? 'alert' : undefined} style={styles.body}>{model.readinessLabel}</Text>
          {error && onRetry ? <Pressable accessibilityRole="button" accessibilityLabel={error === 'load' ? '重試讀取提醒設定' : '重試儲存提醒設定'} disabled={retrying} onPress={() => { setRetrying(true); void onRetry().catch(() => undefined).finally(() => setRetrying(false)); }} style={styles.button}><Text style={styles.buttonText}>{retrying ? '重試中…' : error === 'load' ? '重新讀取' : '重試儲存'}</Text></Pressable> : null}</View>}
        <SettingSwitch icon="bible" title="讀經提醒" detail={permission === 'denied' ? model.permissionLabel : '到了時間還沒讀，提醒你'} on={readingEnabled} onChange={onReadingChange} />
        <SettingRow title="提醒時間" right={<Pressable accessibilityRole="button" accessibilityLabel={model.readingTimeLabel} accessibilityState={{ expanded: choosing }} hitSlop={6} onPress={() => setChoosing((open) => !open)} style={styles.timeButton}><Text style={styles.timeText}>{`${readingTime} ${choosing ? '▴' : '▾'}`}</Text></Pressable>} />
        {choosing ? <View style={styles.wheel}><TimeWheelPicker value={readingTime} onChange={onReadingTimeChange} /></View> : null}
        {children}
      </SettingGroup>
      {showMeeting && <View style={styles.timeRow}>
        <Text style={styles.label}>{model.meetingAdvanceLabel}</Text>
        <View style={styles.chips}>{[5, 15, 30, 60].map((minutes) => <Pressable key={minutes} accessibilityRole="button" accessibilityLabel={`聚會提前${minutes}分鐘`} accessibilityState={{ selected: meetingAdvanceMinutes === minutes }} onPress={() => onMeetingAdvanceChange(minutes)} style={[styles.chip, meetingAdvanceMinutes === minutes && styles.chipActive]}><Text style={[styles.chipText, meetingAdvanceMinutes === minutes && styles.chipTextActive]}>{minutes}</Text></Pressable>)}</View>
      </View>}
      {showMeeting && <SettingSwitch title="聚會提醒" detail={model.deliveryLabel} on={meetingEnabled} onChange={onMeetingChange} />}
      {permission === 'denied' && onOpenSettings ? <Pressable accessibilityRole="button" accessibilityLabel="開啟系統通知設定" onPress={onOpenSettings} style={styles.button}><Text style={styles.buttonText}>開啟系統設定</Text></Pressable> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Settings read as a ruled list: one hairline-separated row per decision, each
  // row at least 52dp. Control boundaries move to borderStrong (3.57:1) so the
  // text field and the unselected chips satisfy WCAG 1.4.11; border was 1.53:1.
  label: { color: theme.colors.ink, fontSize: theme.type.body.size, lineHeight: theme.type.body.line, fontWeight: '700' },
  body: { color: theme.colors.muted, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
  button: { minHeight: theme.control.tap, borderColor: theme.colors.accent, backgroundColor: theme.colors.accentSoft, borderWidth: 1.5, borderRadius: theme.radius.button, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: theme.colors.accent, fontSize: theme.type.label.size, fontWeight: '700' },
  state: { paddingVertical: 10, gap: 8 }, wheel: { paddingBottom: 10 }, timeButton: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 10, borderWidth: 1.5, borderColor: theme.colors.primary }, timeText: { color: theme.colors.primaryText, fontSize: 16, fontWeight: '800' },
  timeRow: { borderTopColor: theme.colors.border, borderTopWidth: theme.control.hairline, gap: theme.spacing.xs, paddingTop: theme.spacing.sm },
  chips: { flexDirection: 'row', gap: theme.spacing.sm, flexWrap: 'wrap' },
  chip: { minWidth: theme.control.tap, minHeight: theme.control.tapCompact, alignItems: 'center', justifyContent: 'center', borderColor: theme.colors.borderStrong, borderWidth: theme.control.hairline, borderRadius: theme.radius.button, paddingHorizontal: theme.spacing.sm },
  chipActive: { backgroundColor: theme.colors.primaryFill, borderColor: theme.colors.primary },
  chipText: { color: theme.colors.primaryText, fontSize: theme.type.label.size, fontWeight: '700' },
  chipTextActive: { color: theme.colors.white },
});
