import { useSyncExternalStore } from 'react';

/**
 * 外觀 (光佑 2026-12-25: 「應該要讓大家可以自己改自己的 background」): the picture behind the scripture and whether it moves as
 * the app opens. On this phone only, whoever signs in. Read once before anything is drawn, because the app's colours follow it.
 */
export type LookBackground = 'month' | 'plain' | number;
/** 夜間模式 (光佑 2026-11-04, the four choices he approved): 晚上自動 (18:00 to 06:00 on the phone's clock), 跟手機, 一直深色, 一直白底. White until somebody chooses (光佑 2026-12-26). */
export type LookNight = 'auto' | 'system' | 'dark' | 'light';
export interface Look { background: LookBackground; motion: boolean; night: LookNight }
export const DEFAULT_LOOK: Look = { background: 'month', motion: true, night: 'light' };
export const LOOK_KEY = 'qingmu.look.v1';
/** Until 2026-12-26 晚上自動 was what everybody had, and was written down with any other choice: without this mark it was nobody's own. */
const CHOSEN = 2;
const MOVED_KEY = 'qingmu.look.moved.v1';
/** 素色 wears one quiet colour all year: January's grey blue. */
export const PLAIN_MONTH = 1;

const NIGHTS: readonly unknown[] = ['auto', 'system', 'dark', 'light'];
const isBackground = (value: unknown): value is LookBackground => value === 'month' || value === 'plain' || (Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 12);
export function parseLook(stored: unknown): Look {
  try {
    const value = JSON.parse(String(stored)) as (Partial<Look> & { v?: number }) | null, night = value?.night === 'auto' && value.v !== CHOSEN ? undefined : value?.night;
    return { background: isBackground(value?.background) ? value.background : DEFAULT_LOOK.background, motion: typeof value?.motion === 'boolean' ? value.motion : DEFAULT_LOOK.motion, night: NIGHTS.includes(night) ? night! : DEFAULT_LOOK.night };
  } catch { return DEFAULT_LOOK; }
}
/** The month whose colours the app wears. */
export const colourMonth = (look: Look, month: number): number => look.background === 'month' ? month : look.background === 'plain' ? PLAIN_MONTH : look.background;
/** The month whose picture is behind the scripture; none on 素色. */
export const sceneMonth = (look: Look, month: number): number | null => look.background === 'plain' ? null : colourMonth(look, month);

/** 18:00 is night, 06:00 is not. */
export const isNight = (look: Look, now: Date, phoneIsDark: boolean): boolean => look.night === 'dark' || (look.night === 'system' ? phoneIsDark : look.night === 'auto' && (now.getHours() >= 18 || now.getHours() < 6));

// Loaded here, not imported: the tests and the drawings on a computer have no phone storage.
const storage = (): { getItem(key: string): string | null; setItemAsync(key: string, value: string): Promise<void> } | null => { try { return require('expo-secure-store'); } catch { return null; } };
function read(): Look { try { return parseLook(storage()?.getItem(LOOK_KEY)); } catch { return DEFAULT_LOOK; } }

type Appearance = { getColorScheme(): string | null | undefined; setColorScheme(scheme: string): void };
const appearance = (): Appearance | undefined => { try { return (require('react-native') as unknown as { Appearance?: Appearance }).Appearance; } catch { return undefined; } };
const phoneIsDark = (): boolean => { try { return appearance()?.getColorScheme() === 'dark'; } catch { return false; } };
/** The phone's own dialogs, menus and keyboard: dark with the app at night, otherwise the phone's own. */
const dressPhone = (dark: boolean): void => { try { appearance()?.setColorScheme(dark ? 'dark' : 'unspecified'); } catch { /* the phone's own look stays */ } };
// The cloud's test phones run at any hour: for them, and where there is no phone at all, 晚上自動 is day.
const night = (look: Look, now: Date): boolean => storage() !== null && isNight(look, look.night === 'auto' && process.env.EXPO_PUBLIC_QINGMU_FIXTURE ? new Date(2027, 0, 1, 12) : now, phoneIsDark());

/** What the app started with: its colours keep to this until the next start. */
export const STARTED_LOOK: Look = read();
export const STARTED_NIGHT: boolean = night(STARTED_LOOK, new Date());
dressPhone(STARTED_NIGHT && STARTED_LOOK.night !== 'system');
/** Loading a web page puts the phone's own light back on the app's window (PanelModal.tsx). */
export const dressPhoneAgain = (): void => {
  if (current.night === 'system') return; // the phone is dark by itself, and must stay free to say so
  dressPhone(false); dressPhone(true);
};
/** True for the first opening of a day on this phone; kept here because the scripture's page keeps nothing of its own. */
export function firstOpenOf(day: string): boolean {
  try {
    if (storage()?.getItem(MOVED_KEY) === day) return false;
    void Promise.resolve(storage()?.setItemAsync(MOVED_KEY, day)).catch(() => undefined);
  } catch { /* once each time the app starts */ }
  return true;
}
/** Whether the app would start in the other light now: evening came, the phone turned dark, or somebody chose. */
export const lightChanged = (now: Date = new Date()): boolean => night(current, now) !== STARTED_NIGHT;
let current = STARTED_LOOK;
const listeners = new Set<() => void>();
export const getLook = (): Look => current;
export function setLook(change: Partial<Look>): Promise<void> {
  current = { ...current, ...change };
  if (change.night === 'system') dressPhone(false); // so that the phone says its own light, not the one put on it
  listeners.forEach((listener) => listener());
  // Seen at once; a failed write only means it is not remembered at the next start.
  try { return Promise.resolve(storage()?.setItemAsync(LOOK_KEY, JSON.stringify({ ...current, v: CHOSEN }))).catch(() => undefined); } catch { return Promise.resolve(); }
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useLook = (): Look => useSyncExternalStore(subscribe, getLook, getLook);
