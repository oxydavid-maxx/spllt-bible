
/**
 * 字的大小 (光佑 2026-12-25: 「整個系統的字型大小一起調整，不是只有讀經的調整」): one choice on this phone for every
 * page and the scripture. Read once, as the app starts, like 外觀 (look.ts): every style is written with it.
 */
export const TEXT_SIZES = [
  { id: 'small', name: '小', app: 0.94, scripture: 16 },
  { id: 'normal', name: '標準', app: 1, scripture: 20 }, // 16 until 光佑 2026-12-26「字太小了」
  { id: 'large', name: '大', app: 1.12, scripture: 22 },
  { id: 'larger', name: '特大', app: 1.25, scripture: 24 },
  { id: 'largest', name: '最大', app: 1.4, scripture: 28 },
] as const;
export type TextSizeId = typeof TEXT_SIZES[number]['id'];
export const TEXT_SIZE_KEY = 'qingmu.textsize.v1';
// Loaded here, not imported, as in look.ts: the tests have no phone storage.
const storage = (): { getItem(key: string): string | null; setItemAsync(key: string, value: string): Promise<void> } | null => { try { return require('expo-secure-store'); } catch { return null; } };
const read = (): TextSizeId => { try { const kept = storage()?.getItem(TEXT_SIZE_KEY); return TEXT_SIZES.find((size) => size.id === kept)?.id ?? 'normal'; } catch { return 'normal'; } };
export const STARTED_SIZE = TEXT_SIZES.find((size) => size.id === read())!;

const SCRIPTURE_KEY = 'qingmu.textsize.scripture.v1';
/** Kept for the next start; the caller starts the app again (restartInNewLight). The scripture's size waits until its reader is there. */
export const keepTextSize = async (id: TextSizeId): Promise<void> => {
  try { await storage()?.setItemAsync(SCRIPTURE_KEY, String(TEXT_SIZES.find((size) => size.id === id)!.scripture)); await storage()?.setItemAsync(TEXT_SIZE_KEY, id); } catch { /* as before at the next start */ }
};
/** The scripture's size chosen and not yet put on; `putOn` once it is. */
export const waitingScripture = (): number | null => { try { const points = Number(storage()?.getItem(SCRIPTURE_KEY)); return points >= 12 && points <= 28 ? points : null; } catch { return null; } };
export const putOn = (): void => { try { void storage()?.setItemAsync(SCRIPTURE_KEY, '').catch(() => undefined); } catch { /* put on once more next time */ } };

const scale = STARTED_SIZE.app;
/** A box that holds words grows with them, never smaller than drawn. */
export const roomFor = (points: number): number => Math.round(points * Math.max(1, scale));
/** Words no StyleSheet writes (a chart's numbers, the tab bar's names); `most` keeps them in the room they have. */
export const drawnText = (points: number, most = Infinity): number => Math.min(most, points * scale);
/** Every StyleSheet.create after this module writes its words at the chosen size (Theme.ts imports it first). */
if (scale !== 1) {
  const StyleSheet = (require('react-native') as unknown as { StyleSheet: { create(styles: unknown): unknown } }).StyleSheet, plain = StyleSheet.create;
  const sized = (styles: Record<string, Record<string, unknown>>) => plain(Object.fromEntries(Object.entries(styles).map(([name, style]) => {
    if (!style || (typeof style.fontSize !== 'number' && typeof style.lineHeight !== 'number')) return [name, style];
    const next = { ...style };
    for (const key of ['fontSize', 'lineHeight'] as const) if (typeof style[key] === 'number') next[key] = Math.round((style[key] as number) * scale * 2) / 2;
    return [name, next];
  })) as never);
  StyleSheet.create = sized as typeof plain;
}
