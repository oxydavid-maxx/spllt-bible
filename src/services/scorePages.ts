/**
 * Where one's own 查看分數 page is, for each day answered inside the app (光佑 2026-12-24: 再點「8 分」看同一頁). Kept on
 * this phone only: the address opens the answers without a sign-in, so it is never sent anywhere. A day answered in LINE
 * has none.
 */
// SecureStore keys take only alphanumerics, '.', '-' and '_'; member IDs include ':'.
const keyOf = (memberId: string, date: string) => `qingmu.score.v1.${Array.from(memberId, (character) => character.codePointAt(0)!.toString(16)).join('_')}.${date}`;
const formOf = (url: string) => url.split('/viewscore')[0];
/** The first answer on a form is the one that counts, so its page stays; only a corrected form's takes its place. */
export async function keepScorePage(memberId: string, date: string, url: string): Promise<void> {
  try {
    const seen = await scorePageOf(memberId, date);
    if (seen === null || formOf(seen) !== formOf(url)) await (await import('expo-secure-store')).setItemAsync(keyOf(memberId, date), url);
  } catch { /* the score itself is still shown */ }
}
export async function scorePageOf(memberId: string, date: string): Promise<string | null> {
  try { return await (await import('expo-secure-store')).getItemAsync(keyOf(memberId, date)); } catch { return null; }
}
export async function forgetScorePage(memberId: string, date: string): Promise<void> {
  try { await (await import('expo-secure-store')).deleteItemAsync(keyOf(memberId, date)); } catch { /* it is only looked at after an answer */ }
}
