import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { ensureClientInstallSchema, latestClientInstall, readClientReport, recordClientInstall } from '../../server/clientInstalls';
import { sheetClientColumns } from '../../server/rewardSheetStats';

const INSTALL = '7c1e2f3a-4b5c-4d6e-8f70-112233445566';
const headers = (source?: string, platform = 'ios') => ({
  'x-qingmu-client-install': INSTALL, 'x-qingmu-client-platform': platform, 'x-qingmu-client-version': '0.5.35',
  'x-qingmu-client-build': '60', ...(source ? { 'x-qingmu-client-source': source } : {}),
});

describe('who moved to the App Store (光佑 2026-12-06 「要記錄一下誰換了」)', () => {
  it('reads where an iPhone was installed from, and ignores anything else', () => {
    expect(readClientReport(headers('testflight'))?.source).toBe('testflight');
    expect(readClientReport(headers('app-store'))?.source).toBe('app-store');
    expect(readClientReport(headers('sideload'))?.source).toBeNull();
    expect(readClientReport(headers())?.source).toBeNull();
    expect(readClientReport(headers('app-store', 'android'))?.source).toBeNull();
  });

  it('keeps it per installation and updates it when the same phone moves to the App Store', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`CREATE TABLE client_installs (install_id TEXT PRIMARY KEY, member_id TEXT NOT NULL, platform TEXT NOT NULL,
      app_version TEXT NOT NULL, app_build TEXT, update_id TEXT, last_seen_date TEXT NOT NULL)`);
    ensureClientInstallSchema(db); // an existing table without the column gets it in place
    recordClientInstall(db, 'm1', readClientReport(headers('testflight'))!, '2026-12-06');
    expect(latestClientInstall(db, 'm1')?.source).toBe('testflight');
    recordClientInstall(db, 'm1', readClientReport(headers('app-store'))!, '2026-12-06');
    expect(latestClientInstall(db, 'm1')?.source).toBe('app-store');
  });

  it('shows it in the sheet 版本 column, and nothing extra for Android or a phone that did not say', () => {
    const base = { platform: 'ios' as const, version: '0.5.35', updateId: null, lastSeenDate: '2026-12-07' };
    expect(sheetClientColumns({ ...base, source: 'app-store' }).version).toBe('0.5.35 · App Store');
    expect(sheetClientColumns({ ...base, source: 'testflight' }).version).toBe('0.5.35 · TestFlight');
    expect(sheetClientColumns(base).version).toBe('0.5.35');
    expect(sheetClientColumns({ ...base, platform: 'android', source: 'app-store' }).version).toBe('0.5.35');
  });
});
