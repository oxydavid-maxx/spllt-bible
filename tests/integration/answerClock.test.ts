import { afterEach, expect, it, vi } from 'vitest';
import { createDatabase } from '../../server/db';
import { createHttpServer } from '../../server/http';

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

/** 答題提醒 (光佑 2026-12-24): the sheet calls only when there is a new answer, so the server itself looks at seven. */
it('tells at seven when the form opened at half past six and nobody has answered since', async () => {
  vi.stubEnv('QINGMU_QUIZ_LAUNCHED', 'true');
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] }); vi.setSystemTime('2027-01-05T22:35:00Z');
  const database = createDatabase({ members: [{ id: 'read', displayName: 'read', groupId: 'g' }] }), pushIos = vi.fn(async (_token: string, _alert: unknown) => undefined);
  const { stop } = createHttpServer({ fixtureToken: 't', database, pushIos: pushIos as never });
  database.db.prepare("INSERT INTO quiz_members(member_id, join_state, form_name, small_group, updated_at) VALUES('read', 'invited', 'read', '應許小組', '')").run();
  database.db.prepare("INSERT INTO device_delivery_tokens(installation_id, member_id, platform, token, created_at, updated_at) VALUES('i', 'read', 'IOS', 'token', '', '')").run();
  database.db.prepare("INSERT INTO completions VALUES('read', 'p', '2027-01-06', 'COMPLETED', 1, 'CONFIRMED', 'x')").run();
  database.db.prepare("INSERT INTO church_forms(form_id, task_date, title, public_url, groups_json, synced_at, posted_at) VALUES('F', '2027-01-06', '答題', 'https://docs.google.com/forms/d/e/F/viewform', '[]', '', '2027-01-05T22:30:00Z')").run();
  await vi.advanceTimersByTimeAsync(20 * 60_000);
  expect(pushIos).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(20 * 60_000);
  expect(pushIos).toHaveBeenCalledTimes(1);
  await stop();
});
