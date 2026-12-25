import { useSyncExternalStore } from 'react';

/**
 * 外觀 (光佑 2026-12-25: 「應該要讓大家可以自己改自己的 background」): the picture behind the scripture and whether it moves as
 * the app opens. On this phone only, whoever signs in. Read once before anything is drawn, because the app's colours follow it.
 */
export type LookBackground = 'month' | 'plain' | number;
export interface Look { background: LookBackground; motion: boolean }
export const DEFAULT_LOOK: Look = { background: 'month', motion: true };
export const LOOK_KEY = 'qingmu.look.v1';
/** 素色 wears one quiet colour all year: January's grey blue. */
export const PLAIN_MONTH = 1;

const isBackground = (value: unknown): value is LookBackground => value === 'month' || value === 'plain' || (Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 12);
export function parseLook(stored: unknown): Look {
  try {
    const value = JSON.parse(String(stored)) as Partial<Look> | null;
    return { background: isBackground(value?.background) ? value.background : DEFAULT_LOOK.background, motion: typeof value?.motion === 'boolean' ? value.motion : DEFAULT_LOOK.motion };
  } catch { return DEFAULT_LOOK; }
}
/** The month whose colours the app wears. */
export const colourMonth = (look: Look, month: number): number => look.background === 'month' ? month : look.background === 'plain' ? PLAIN_MONTH : look.background;
/** The month whose picture is behind the scripture; none on 素色. */
export const sceneMonth = (look: Look, month: number): number | null => look.background === 'plain' ? null : colourMonth(look, month);

// Loaded here, not imported: the tests and the drawings on a computer have no phone storage.
const storage = (): { getItem(key: string): string | null; setItemAsync(key: string, value: string): Promise<void> } | null => { try { return require('expo-secure-store'); } catch { return null; } };
function read(): Look { try { return parseLook(storage()?.getItem(LOOK_KEY)); } catch { return DEFAULT_LOOK; } }

/** What the app started with: its colours keep to this until the next start. */
export const STARTED_LOOK: Look = read();
let current = STARTED_LOOK;
const listeners = new Set<() => void>();
export const getLook = (): Look => current;
export function setLook(change: Partial<Look>): void {
  current = { ...current, ...change };
  listeners.forEach((listener) => listener());
  // Seen at once; a failed write only means it is not remembered at the next start.
  try { void storage()?.setItemAsync(LOOK_KEY, JSON.stringify(current))?.catch?.(() => undefined); } catch { /* best effort */ }
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useLook = (): Look => useSyncExternalStore(subscribe, getLook, getLook);
