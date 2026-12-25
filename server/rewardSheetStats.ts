import type { DatabaseSync } from 'node:sqlite';
import { taipeiDate } from '../src/domain/gamificationV1';
import { latestClientInstall, type ClientInstall } from './clientInstalls';
import { congregationOf, type Congregation } from './congregation';
import { memberReadingDays } from './devotionProgress';
import { totalEarned, walletBalance } from './gamification';
import { answeringAs } from './quiz';
import { quizStats } from './quizResponses';
import { YOUTH_GROUP } from '../src/domain/quiz';
import { sheetAdminMemberIds } from './sheetAdmins';

export interface RewardSheetReadingRow {
  name: string;
  /** 答題 this year (光佑 2026-12-25): the small group, how many days, how many points. */
  group: string;
  quizDays: number;
  quizPoints: number;
  /** Answers the church's form without the app: no reading, no 管理者 box. */
  formOnly?: true;
  monthlyReadingDays: string;
  earnedTotal: number;
  redeemableBalance: number;
  lastReadingDate: string;
  /** 管理者 (光佑 2026-10-21): from the private settings or checked in the sheet (server/sheetAdmins.ts). */
  admin: boolean;
  /** From the private settings: the sheet always shows the check and cannot take it away. */
  adminFromSettings: boolean;
  /**
   * The name was given in this very push (a newcomer, maybe taking a deleted member's freed name): a check still on
   * the sheet under it belonged to the row before, so the script writes `admin` instead of keeping that check.
   */
  newLabel: boolean;
  /** The most recently opened phone (server/clientInstalls.ts); all three blank when no app of theirs has reported. */
  phone: '' | 'iPhone' | 'Android';
  /** Store version and the end of the running OTA update, e.g. 「0.5.35 · 更新 bff271」, as 全體 (管理) shows it. */
  version: string;
  /** The Taipei day the app was last opened, e.g. 「20261021 (三)」. */
  lastOpened: string;
}
export type RewardSheetReadingStats = Record<Congregation, RewardSheetReadingRow[]>;

/** 「YYYYMMDD (週)」 for a Taipei date YYYY-MM-DD, the way the sheet writes every day. */
const dayLabel = (date: string) => `${date.replaceAll('-', '')} (${'日一二三四五六'[new Date(`${date}T12:00:00Z`).getUTCDay()]})`;

/** The 手機, 版本 and 最後打開 columns for one phone (光佑 2026-10-21); blank when it never reported. */
export function sheetClientColumns(client: (Pick<ClientInstall, 'platform' | 'version' | 'updateId' | 'lastSeenDate'> & Pick<Partial<ClientInstall>, 'source'>) | null): Pick<RewardSheetReadingRow, 'phone' | 'version' | 'lastOpened'> {
  if (!client) return { phone: '', version: '', lastOpened: '' };
  // The end of the update id, as on the account page and 全體 (管理) (tests/ui/peopleClientVersion.test.ts holds them together).
  const update = client.updateId ? ` · 更新 ${client.updateId.replace(/-/g, '').slice(-6)}` : '';
  // 2026-12-06 (光佑 「要記錄一下誰換了」): an iPhone says whether it still runs the TestFlight build.
  const from = client.platform === 'ios' && client.source ? (client.source === 'app-store' ? ' · App Store' : ' · TestFlight') : '';
  return { phone: client.platform === 'ios' ? 'iPhone' : 'Android', version: `${client.version}${update}${from}`, lastOpened: dayLabel(client.lastSeenDate) };
}

/**
 * Called after applyRewardSheet, so labels, redemption deductions and 管理者 checks reflect this very push.
 * `settingsAdminIds` are the administrators from the private settings (server/routes.ts); `newLabels` the labels
 * applyRewardSheet gave in this push.
 */
export function rewardSheetReadingStats(db: DatabaseSync, now: Date, settingsAdminIds: readonly string[] = [], newLabels: ReadonlySet<string> = new Set(), withFormOnly = false): RewardSheetReadingStats {
  const currentMonth = taipeiDate(now).slice(0, 7);
  const months: string[] = [];
  for (let month = '2026-09'; month <= currentMonth;) {
    months.push(month);
    const [year, value] = month.split('-').map(Number);
    month = new Date(Date.UTC(year, value, 1)).toISOString().slice(0, 7);
  }
  const members = db.prepare(`SELECT m.id, l.label FROM members m JOIN member_sheet_labels l ON l.member_id = m.id
    WHERE m.disabled_at IS NULL OR m.disabled_at = 0`).all() as Array<{ id: string; label: string }>;
  const latest = db.prepare("SELECT MAX(task_date) AS date FROM completions WHERE member_id = ? AND status = 'COMPLETED'");
  const fromSheet = new Set(sheetAdminMemberIds(db));
  const result: RewardSheetReadingStats = { youth: [], main: [] };
  const today = taipeiDate(now), quiz = quizStats(db, today, members.map((member) => answeringAs(db, member.id)));
  for (const [index, member] of members.entries()) {
    const last = (latest.get(member.id) as { date: string | null }).date;
    const adminFromSettings = settingsAdminIds.includes(member.id);
    result[congregationOf(db, member.id)].push({
      name: member.label,
      group: quiz.members[index].group, quizDays: quiz.members[index].days, quizPoints: quiz.members[index].points,
      monthlyReadingDays: months.map((month) => `${Number(month.slice(5))}月${memberReadingDays(db, member.id, month)}`).join(', '),
      earnedTotal: totalEarned(db, member.id),
      redeemableBalance: walletBalance(db, member.id),
      lastReadingDate: last ? dayLabel(last) : '',
      admin: adminFromSettings || fromSheet.has(member.id),
      adminFromSettings,
      newLabel: newLabels.has(member.label),
      ...sheetClientColumns(latestClientInstall(db, member.id)),
    });
  }
  // An older script would give these rows a 管理者 box, and an unchecked box takes a namesake's rights away.
  if (withFormOnly) for (const { group, name, days, points } of quiz.others) result[group === YOUTH_GROUP ? 'youth' : 'main'].push({
    name, group, quizDays: days, quizPoints: points, formOnly: true, monthlyReadingDays: '', earnedTotal: 0, redeemableBalance: 0, lastReadingDate: '',
    admin: false, adminFromSettings: false, newLabel: false, phone: '', version: '', lastOpened: '',
  });
  // People without the app come last; the rest as before.
  for (const side of ['youth', 'main'] as const) result[side].sort((left, right) => Number(left.formOnly ?? false) - Number(right.formOnly ?? false) || right.earnedTotal - left.earnedTotal || left.name.localeCompare(right.name, 'zh-Hant'));
  return result;
}
