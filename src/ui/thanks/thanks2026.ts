import { useSyncExternalStore } from 'react';
import { STARTED_NIGHT } from '../look';

/**
 * 謝謝你 2026 一起讀經, all of 2027 (光佑 2026-12-26): whoever has 2026 points sees a gold or a silver mark on their own avatar and
 * score, a thank-you once, and 今天飄花. Gold from 8 points (the first two 梯隊 as they stood that day), silver below. A line in points,
 * not in places, so nobody's colour changes because somebody else made up a day. Only the member sees it: never on a friend,
 * and the words never name a 梯隊.
 */
export type ThanksTier = 'gold' | 'silver';
export const GOLD_FROM = 8;
export const THANKS_YEAR_ENDS = '2028-01-01';
/** The last days of December can be made up until 6 January; from here on the points no longer move. */
export const POINTS_SETTLED = '2027-01-08';
export const tierOf = (points: number | null, today: string): ThanksTier | null => points === null || points <= 0 || today >= THANKS_YEAR_ENDS ? null : points >= GOLD_FROM ? 'gold' : 'silver';
/** `line` is a watercolour ring and an edge, never words; words on `soft` stay ink and muted. */
export const THANKS_COLOURS: Record<ThanksTier, { line: string; light: string; soft: string }> = {
  gold: { line: '#D2952B', light: '#F0CB7A', soft: STARTED_NIGHT ? '#2C2615' : '#FFF8E6' },
  silver: { line: '#8398A6', light: '#C3CFD7', soft: STARTED_NIGHT ? '#22292D' : '#EFF4F6' },
};

export interface Thanks { memberId: string | null; points: number | null; /** The thank-you was seen on this phone. */ welcomed: boolean; /** The day 今天飄花 was pressed. */ fall: string | null }
const NOTHING: Thanks = { memberId: null, points: null, welcomed: true, fall: null };
let state = NOTHING;
const listeners = new Set<() => void>();
const publish = (next: Thanks) => { state = next; listeners.forEach((listener) => listener()); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const key = (memberId: string) => `qingmu.thanks2026.v1.${Array.from(memberId, (character) => character.codePointAt(0)!.toString(16)).join('_')}`;
// Loaded when used: the tests and the drawings on a computer have no phone storage.
type Storage = { getItemAsync(key: string): Promise<string | null>; setItemAsync(key: string, value: string): Promise<void> };
const storage = async (): Promise<Storage | null> => { try { return await import('expo-secure-store') as unknown as Storage; } catch { return null; } };
function save(change: Partial<Thanks>): void {
  const next = { ...state, ...change };
  publish(next);
  if (next.memberId) void storage().then((phone) => phone?.setItemAsync(key(next.memberId!), JSON.stringify({ points: next.points, welcomed: next.welcomed, fall: next.fall }))).catch(() => undefined);
}

/** What this phone remembers of the member; null points: not asked yet. */
export async function openThanks(memberId: string): Promise<Thanks> {
  if (state.memberId === memberId) return state;
  let kept: Partial<Thanks> = {};
  try { kept = JSON.parse((await (await storage())?.getItemAsync(key(memberId))) ?? '{}') as Partial<Thanks>; } catch { /* asked again */ }
  publish({ memberId, points: typeof kept.points === 'number' ? kept.points : null, welcomed: kept.welcomed === true, fall: typeof kept.fall === 'string' ? kept.fall : null });
  return state;
}
export const closeThanks = (): void => { if (state !== NOTHING) publish(NOTHING); };
export const keepPoints = (memberId: string, points: number): void => { if (state.memberId === memberId && state.points !== points) save({ points }); };
export const welcomed = (): void => save({ welcomed: true });
export const fallToday = (today: string): void => save({ fall: today });

/** The signed-in member's; nothing for anybody else's id. */
export function useThanks(memberId: string | null | undefined): Thanks {
  const now = useSyncExternalStore(subscribe, () => state, () => state);
  return memberId && now.memberId === memberId ? now : NOTHING;
}
