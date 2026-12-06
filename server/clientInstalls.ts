import type { DatabaseSync } from 'node:sqlite';

/**
 * Which version each phone runs, and the last day it was opened (光佑 2026-10-21: 「以後能不能紀錄誰用的是什麼
 * 版本？」). The app sends five headers with every request to this server (src/services/clientInfo.ts); a
 * signed-in request carrying them updates one row per installation. Only administrators read it back: the 全體
 * (管理) list (server/routes.ts) and, since 光佑's 2026-10-21 request, the 手機/版本/最後打開 columns of the
 * prize sheet's 讀經統計 pages (server/rewardSheetStats.ts); friends never see it.
 *
 * Older apps send none of these headers and are served exactly as before. Superseded 2026-10-31 (維護者:「回報表看起來
 * 少很多人」): the headers only arrived with the 10/21 OTA, so a fresh install of the store build and every older
 * build were missing from the list. A signed-in request without them now records one 「舊版」 row per member and
 * platform (recordLegacyClientInstall); the platform comes from the native networking User-Agent, else from the
 * member's push registration, else nothing is recorded. The phone's own report replaces that row.
 * A malformed header records nothing rather than half a row. The day is enough (Taipei date, no time),
 * and a request that changes nothing writes nothing, so a member opening the app twenty times a day costs
 * one write. Account deletion clears the rows (server/accountDeletion.ts).
 */
export interface ClientInstall {
  platform: 'android' | 'ios';
  version: string;
  build: string | null;
  updateId: string | null;
  lastSeenDate: string;
  /** iPhone only, from 2026-12-06: 'testflight' or 'app-store'; null when the phone did not say. */
  source?: 'testflight' | 'app-store' | null;
}

export interface ClientReport {
  installId: string;
  platform: 'android' | 'ios';
  version: string;
  build: string | null;
  updateId: string | null;
  source?: 'testflight' | 'app-store' | null;
}

export const CLIENT_HEADERS = {
  install: 'x-qingmu-client-install',
  platform: 'x-qingmu-client-platform',
  version: 'x-qingmu-client-version',
  build: 'x-qingmu-client-build',
  update: 'x-qingmu-client-update',
  source: 'x-qingmu-client-source',
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
/** What the 全體 list and the prize sheet show for a phone that runs an app too old to say its version. */
export const LEGACY_VERSION = '舊版';
const legacyInstallId = (memberId: string, platform: 'android' | 'ios') => `legacy:${memberId}:${platform}`;
const BUILD = /^\d{1,9}$/;

export function ensureClientInstallSchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS client_installs (
    install_id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL,
    platform TEXT NOT NULL CHECK(platform IN ('android', 'ios')),
    app_version TEXT NOT NULL,
    app_build TEXT,
    update_id TEXT,
    last_seen_date TEXT NOT NULL
  ); CREATE INDEX IF NOT EXISTS client_installs_member ON client_installs(member_id, last_seen_date)`);
  // 2026-12-06: where an iPhone was installed from (TestFlight or App Store). Added in place; old rows stay NULL.
  const columns = db.prepare('PRAGMA table_info(client_installs)').all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'install_source')) db.exec('ALTER TABLE client_installs ADD COLUMN install_source TEXT');
}

function header(headers: Record<string, string | undefined>, name: string): string | undefined {
  const value = headers[name];
  return typeof value === 'string' ? value.trim() : undefined;
}

/** The app's own report, or null when it is absent (an older app) or anything in it is malformed. */
export function readClientReport(headers: Record<string, string | undefined>): ClientReport | null {
  const installId = header(headers, CLIENT_HEADERS.install);
  const platform = header(headers, CLIENT_HEADERS.platform);
  const version = header(headers, CLIENT_HEADERS.version);
  const build = header(headers, CLIENT_HEADERS.build) || null;
  const updateId = header(headers, CLIENT_HEADERS.update) || null;
  const rawSource = header(headers, CLIENT_HEADERS.source);
  // An unknown source is left out rather than refusing the whole report.
  const source = rawSource === 'testflight' || rawSource === 'app-store' ? rawSource : null;
  if (!installId || !UUID.test(installId)) return null;
  if (platform !== 'android' && platform !== 'ios') return null;
  if (!version || !VERSION.test(version)) return null;
  if (build !== null && !BUILD.test(build)) return null;
  if (updateId !== null && !UUID.test(updateId)) return null;
  return { installId: installId.toLowerCase(), platform, version, build, updateId: updateId?.toLowerCase() ?? null, source: platform === 'ios' ? source : null };
}

/**
 * One row per installation, the newest report only. The WHERE clause makes an unchanged report a no-op, so
 * the database is written at most once a day per phone unless the phone changed version or member.
 */
export function recordClientInstall(db: DatabaseSync, memberId: string, report: ClientReport, date: string): void {
  db.prepare(`INSERT INTO client_installs(install_id, member_id, platform, app_version, app_build, update_id, last_seen_date, install_source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(install_id) DO UPDATE SET member_id = excluded.member_id, platform = excluded.platform,
      app_version = excluded.app_version, app_build = excluded.app_build, update_id = excluded.update_id,
      last_seen_date = excluded.last_seen_date, install_source = excluded.install_source
    WHERE client_installs.member_id IS NOT excluded.member_id OR client_installs.platform IS NOT excluded.platform
      OR client_installs.app_version IS NOT excluded.app_version OR client_installs.app_build IS NOT excluded.app_build
      OR client_installs.update_id IS NOT excluded.update_id OR client_installs.last_seen_date IS NOT excluded.last_seen_date
      OR client_installs.install_source IS NOT excluded.install_source`)
    .run(report.installId, memberId, report.platform, report.version, report.build, report.updateId, date, report.source ?? null);
  // The same phone now says its version: its 「舊版」 row from before the update is no longer true.
  db.prepare('DELETE FROM client_installs WHERE install_id = ?').run(legacyInstallId(memberId, report.platform));
}

/**
 * The platform of a signed-in request that carries no report. React Native's networking stack names itself in the
 * User-Agent (okhttp on Android, CFNetwork/Darwin on iOS); anything else (a browser, a script) is not a phone of
 * this app and falls back to the member's newest push registration, which only the app makes.
 */
export function legacyPlatform(db: DatabaseSync, memberId: string, headers: Record<string, string | undefined>): 'android' | 'ios' | null {
  const agent = headers['user-agent'] ?? '';
  if (/\bokhttp\//i.test(agent)) return 'android';
  if (/\bCFNetwork\/|\bDarwin\//.test(agent)) return 'ios';
  try {
    const row = db.prepare(`SELECT platform FROM device_delivery_tokens WHERE member_id = ? AND revoked_at IS NULL
      ORDER BY updated_at DESC LIMIT 1`).get(memberId) as { platform: string } | undefined;
    const platform = row?.platform.toLowerCase();
    return platform === 'android' || platform === 'ios' ? platform : null;
  } catch { return null; }
}

/** One 「舊版」 row per member and platform, moved to the day it was opened; written at most once a day. */
export function recordLegacyClientInstall(db: DatabaseSync, memberId: string, platform: 'android' | 'ios', date: string): void {
  db.prepare(`INSERT INTO client_installs(install_id, member_id, platform, app_version, app_build, update_id, last_seen_date)
    VALUES (?, ?, ?, ?, NULL, NULL, ?)
    ON CONFLICT(install_id) DO UPDATE SET last_seen_date = excluded.last_seen_date
    WHERE client_installs.last_seen_date IS NOT excluded.last_seen_date`)
    .run(legacyInstallId(memberId, platform), memberId, platform, LEGACY_VERSION, date);
}

/** The member's most recently opened installation, or null when no app of theirs has reported yet. */
export function latestClientInstall(db: DatabaseSync, memberId: string): ClientInstall | null {
  const row = db.prepare(`SELECT platform, app_version, app_build, update_id, last_seen_date, install_source FROM client_installs
    WHERE member_id = ? ORDER BY last_seen_date DESC, install_id LIKE 'legacy:%' ASC, rowid DESC LIMIT 1`).get(memberId) as
    { platform: 'android' | 'ios'; app_version: string; app_build: string | null; update_id: string | null; last_seen_date: string; install_source: string | null } | undefined;
  const source = row?.install_source === 'testflight' || row?.install_source === 'app-store' ? row.install_source : null;
  return row ? { platform: row.platform, version: row.app_version, build: row.app_build, updateId: row.update_id, lastSeenDate: row.last_seen_date, ...(source ? { source } : {}) } : null;
}
