import type { SundaySlot } from '../../src/services/announcementClient';
import type { NextSession } from './build';

/**
 * What 光佑 said about one coming Sunday when the sheets say it less clearly (2026-12-20: 「12/27
 * 第一堂是全體去大堂，公告也改清楚」). The job rebuilds the notice every morning, so a hand edit of
 * latest.json lasts until 09:00; a line here lasts as long as that Sunday is the next one.
 * Only the fields named are replaced, a missing row or roster cell is added, and a date without a
 * line is left exactly as the sheets say. The record of a past Sunday never reads this.
 */
export interface Correction {
  sessions?: Partial<Record<'第一堂' | '第二堂', { title: string; kind?: string; owner?: string }>>;
  /** Roster cells by their column name. */
  roles?: Record<string, string>;
  /** The whole day's hours, only for a Sunday that does not keep the usual ones (SUNDAY_SLOTS in the app). */
  slots?: SundaySlot[];
}

export const CORRECTIONS: Record<string, Correction> = {
  '2026-12-27': {
    sessions: {
      第一堂: { kind: '全體去大堂', title: '大堂參加受洗典禮', owner: '竹科靈糧堂 慈雲路65號' },
    },
    roles: { 講員: '主日學全體去大堂' },
  },
};

export function correctSessions(date: string, sessions: NextSession[], corrections = CORRECTIONS): NextSession[] {
  const said = corrections[date]?.sessions;
  if (!said) return sessions;
  return (['第一堂', '第二堂'] as const).flatMap((label) => {
    const planned = sessions.find((session) => session.label === label);
    const words = said[label];
    if (!words) return planned ? [planned] : [];
    return [{ ...(planned ?? { label, kind: null, owner: null }), ...words }];
  });
}

export function correctRoles(date: string, roles: Array<{ label: string; value: string }>, corrections = CORRECTIONS): Array<{ label: string; value: string }> {
  const said = corrections[date]?.roles;
  if (!said) return roles;
  const missing = Object.entries(said).filter(([label]) => !roles.some((role) => role.label === label));
  return [...missing.map(([label, value]) => ({ label, value })), ...roles.map((role) => ({ ...role, value: said[role.label] ?? role.value }))];
}
