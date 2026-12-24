import type { DatabaseSync } from 'node:sqlite';
import type { ApnsAlertSender } from './apnsSender';

/**
 * Tells the admins at once when something the members rely on did not arrive (2026-12-07: two days of 靈修 were
 * dropped and only a reader noticed). It goes to the devices of the configured admins (QINGMU_ADMIN_MEMBER_IDS),
 * not the sheet's 管理者 column, so one problem does not wake a dozen phones. Android gets a plain notification the
 * phone shows by itself; iPhone the usual APNs alert. A send that fails is logged as a class only.
 */

export type AndroidAlertSender = (token: string, alert: { title: string; body: string; collapseKey?: string; data?: Record<string, string> }) => Promise<unknown>;
export interface AdminAlertSenders { android?: AndroidAlertSender; ios?: ApnsAlertSender }
export type AdminAlert = (alert: { title: string; body: string; key: string }) => Promise<{ sent: number; failed: number }>;

export function createAdminAlert(options: { db: DatabaseSync; adminMemberIds: () => readonly string[]; senders: AdminAlertSenders; log?: (line: string) => void }): AdminAlert {
  const log = options.log ?? ((line: string) => console.log(line));
  return async ({ title, body, key }) => {
    const ids = [...new Set(options.adminMemberIds())];
    if (ids.length === 0) { log(`ADMIN_ALERT_NO_ADMIN key=${key}`); return { sent: 0, failed: 0 }; }
    if (!options.senders.android && !options.senders.ios) { log(`ADMIN_ALERT_NO_SENDER key=${key}`); return { sent: 0, failed: 0 }; }
    const tokens = options.db.prepare(`SELECT token, platform FROM device_delivery_tokens WHERE revoked_at IS NULL AND member_id IN (${ids.map(() => '?').join(',')})`)
      .all(...ids) as Array<{ token: string; platform: string }>;
    let sent = 0;
    let failed = 0;
    await Promise.all(tokens.map(async ({ token, platform }) => {
      try {
        if (platform === 'ANDROID' && options.senders.android) await options.senders.android(token, { title, body, collapseKey: key });
        else if (platform === 'IOS' && options.senders.ios) await options.senders.ios(token, { title, body, data: { kind: 'ADMIN_ALERT' }, collapseId: key });
        else return;
        sent += 1;
      } catch (error) {
        failed += 1;
        log(`ADMIN_ALERT_FAILED ${(error instanceof Error ? /^[A-Z][A-Z0-9_]*/.exec(error.message)?.[0] : null) ?? 'TRANSPORT_ERROR'}`);
      }
    }));
    // Nobody reached is the very problem this exists for, so it gets its own word in the log.
    log(sent === 0 ? `ADMIN_ALERT_NO_DEVICE key=${key} tokens=${tokens.length} failed=${failed}` : `ADMIN_ALERT key=${key} sent=${sent} failed=${failed}`);
    return { sent, failed };
  };
}

/** The words, from the reason the server could not use the post (server/devotional.ts). */
export function devotionalRejectedText(rejection: { reason: string; date: string | null }): { title: string; body: string } {
  const day = rejection.date ? `${Number(rejection.date.slice(5, 7))}/${Number(rejection.date.slice(8, 10))} ` : '';
  const why: Record<string, string> = {
    DATE_LINE: '第二行讀不到日期和讀經範圍',
    DATE: '日期不對',
    NO_SECTIONS: '找不到背誦經文、默想經文、用經文禱告任何一段',
    NO_SONG: '沒有 YouTube 詩歌連結',
    UNREADABLE: '開頭不是《標題》',
  };
  return { title: `${day}靈修沒收進 App`, body: `${why[rejection.reason] ?? rejection.reason}。原文已存在後台 .rejected 資料夾。` };
}

export function devotionalPartialText(partial: { date: string; missing: string[] }): { title: string; body: string } {
  return { title: `${Number(partial.date.slice(5, 7))}/${Number(partial.date.slice(8, 10))} 靈修只收到部分段落`, body: `缺${partial.missing.join('、')}，已照傳道的原文顯示。如果是段落標題打錯，請更正後重貼。` };
}

/** 答題 2027 (光佑 2026-12-24): the bot missed the LINE post, and ten answers opened the day's form instead. */
export function quizOpenedByAnswersText(date: string): { title: string; body: string } {
  return { title: `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))} 的答題自動放上去了`, body: '機器人沒收到公布欄的連結，但已經有 10 個人以上作答。' };
}

/** 答題 2027: the link posted in LINE is not a form the owner's account can read. Members can answer; no score can be read. */
export function quizWithoutScoresText(date: string): { title: string; body: string } {
  return { title: `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))} 的答題讀不到分數`, body: '公布欄貼的表單不在公用碟。大家可以照常答，請出題的人把表單移到公用碟。' };
}

/** Monday to Saturday, the day's 靈修 is expected by 08:00 Taipei; Sunday has none. */
export function devotionalMissingText(date: string): { title: string; body: string } {
  return { title: `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))} 靈修 08:00 還沒進 App`, body: '公布欄群組今天還沒收到靈修貼文，或 LINE 沒有送到後台。' };
}
