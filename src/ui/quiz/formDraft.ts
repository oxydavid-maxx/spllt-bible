/**
 * Answers chosen on a form that was left before 提交 (光佑 2026-12-24, 第十七版 c6「答過的先幫你留著」): kept while the app
 * runs, on this phone only, and put back through the form's own fill-in link.
 */
const drafts = new Map<string, string>();
const keyOf = (memberId: string, date: string) => `${memberId}|${date}`;
export function keepDraft(memberId: string, date: string, draft: string | null): void { if (draft) drafts.set(keyOf(memberId, date), draft); else drafts.delete(keyOf(memberId, date)); }
export function withDraft(memberId: string, date: string, url: string): string {
  const draft = drafts.get(keyOf(memberId, date));
  if (!draft) return url;
  const at = new URL(url), chosen = new URLSearchParams(draft);
  // What the link fills in by itself (name, group, 讀完了) stands unless the member changed it.
  for (const key of new Set(chosen.keys())) { at.searchParams.delete(key); for (const value of chosen.getAll(key)) at.searchParams.append(key, value); }
  return at.toString();
}
