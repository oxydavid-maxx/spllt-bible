import { useViewerCapabilities } from '../../services/viewerCapabilities';
import { AdminAllScoresEntry } from '../AdminAllScoresEntry';
import { BackOfficeEntry } from './BackOffice';
import { AdminOtaUpdatesEntry, useEndPreviewForNonAdministrator } from './OtaUpdates';
import { taipeiDate } from '../../domain/gamificationV1';
import { RetakeRow } from '../quiz/RetakeRow';
import { SettingGroup } from '../SettingRows';

/**
 * 我的帳戶的「管理者」區塊 (維護者 2026-10-31，選 A：「同意：我的帳戶管理入口照 A 收成一個管理者區塊」). The three
 * administrator entries used to be drawn three ways: a card marked 管理者 ›, a card whose note began 只給管理者：,
 * and a faint 全體 (管理) › at the foot of the page that read like the delete link. Now one heading says who sees
 * it, once, over one card of three rows. Everyone else sees nothing; the rows share one capabilities lookup.
 *
 * 測試者 (光佑 2026-12-12): a member on the testers' list who is not an administrator gets a card of their own with
 * 先收到測試版更新, and never 全體 or 後台. 答題表單 and 重看新人開頭 are gone (光佑 2026-12-24): the links arrive by themselves.
 */
export function AdminSection() {
  const capabilities = useViewerCapabilities();
  // Before drawing nothing: a role removed during this sign-in still takes the phone off preview (Codex review).
  useEndPreviewForNonAdministrator(capabilities);
  if (!capabilities) return null;
  if (!capabilities.canViewAllScores) {
    if (!capabilities.canUsePreviewUpdates) return null;
    return <SettingGroup title="測試者 (只有你看得到)"><AdminOtaUpdatesEntry /><RetakeRow today={taipeiDate()} /></SettingGroup>;
  }
  return <SettingGroup title="管理者 (只有你看得到)">
    <AdminAllScoresEntry />
    <BackOfficeEntry />
    <AdminOtaUpdatesEntry />
    <RetakeRow today={taipeiDate()} />
  </SettingGroup>;
}
