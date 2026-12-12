import { StyleSheet, Text, View } from 'react-native';
import { useViewerCapabilities } from '../../services/viewerCapabilities';
import { AdminAllScoresEntry } from '../AdminAllScoresEntry';
import { BackOfficeEntry } from './BackOffice';
import { AdminOtaUpdatesEntry, useEndPreviewForNonAdministrator } from './OtaUpdates';
import { QuizFormsEntry, ReplayJoinEntry } from './QuizForms';
import { useAccessSnapshot } from '../quiz/accessStore';
import { theme } from '../Theme';

/**
 * 我的帳戶的「管理者」區塊 (維護者 2026-10-31，選 A：「同意：我的帳戶管理入口照 A 收成一個管理者區塊」). The three
 * administrator entries used to be drawn three ways: a card marked 管理者 ›, a card whose note began 只給管理者：,
 * and a faint 全體 (管理) › at the foot of the page that read like the delete link. Now one heading says who sees
 * it, once, over one card of three rows. Everyone else sees nothing; the rows share one capabilities lookup.
 *
 * 測試者 (光佑 2026-12-12): a member on the testers' list who is not an administrator gets a card of their own with
 * 先收到測試版更新 and 重看新人開頭, and never 全體 or 後台. An administrator with 答題 on also gets 答題表單.
 */
export function AdminSection() {
  const capabilities = useViewerCapabilities();
  // Before drawing nothing: a role removed during this sign-in still takes the phone off preview (Codex review).
  useEndPreviewForNonAdministrator(capabilities);
  const { access } = useAccessSnapshot();
  if (!capabilities) return null;
  if (!capabilities.canViewAllScores) {
    if (!capabilities.canUsePreviewUpdates) return null;
    return <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>測試者 · 只有你看得到</Text>
      <View style={styles.card}>
        <AdminOtaUpdatesEntry />
        {access.tester ? <><View style={styles.divider} /><ReplayJoinEntry /></> : null}
      </View>
    </View>;
  }
  return <View style={styles.section}>
    <Text accessibilityRole="header" style={styles.heading}>管理者 · 只有你看得到</Text>
    <View style={styles.card}>
      <AdminAllScoresEntry />
      <View style={styles.divider} />
      <BackOfficeEntry />
      {access.quiz ? <><View style={styles.divider} /><QuizFormsEntry /></> : null}
      <View style={styles.divider} />
      <AdminOtaUpdatesEntry />
      {access.tester ? <><View style={styles.divider} /><ReplayJoinEntry /></> : null}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.xs, marginTop: theme.spacing.xs },
  heading: { color: theme.colors.muted, fontSize: theme.type.label.size, fontWeight: '700', paddingHorizontal: theme.spacing.xs },
  card: { borderRadius: theme.radius.card, borderWidth: theme.control.hairline, borderColor: theme.colors.primary, backgroundColor: theme.colors.surface, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border },
});
