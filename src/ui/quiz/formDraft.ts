/**
 * Answers chosen on a form that was left before 提交 (光佑 2026-12-24, 第十七版 c6「答過的先幫你留著」): kept while the app
 * runs, on this phone only, and put back through the form's own fill-in link. What the link had filled in by itself (name,
 * group, 讀完了) is not kept: a name or group changed on 個人資料 in between is the one that counts.
 */
const drafts = new Map<string, string>(), filled = new Map<string, URLSearchParams>();
const keyOf = (memberId: string, date: string) => `${memberId}|${date}`;
export function keepDraft(memberId: string, date: string, draft: string | null): void {
  const key = keyOf(memberId, date), given = filled.get(key), chosen = new URLSearchParams(draft ?? ''), own = new URLSearchParams();
  for (const entry of new Set(chosen.keys())) if (given?.getAll(entry).join('\n') !== chosen.getAll(entry).join('\n')) chosen.getAll(entry).forEach((value) => own.append(entry, value));
  if (own.size) drafts.set(key, own.toString()); else drafts.delete(key);
}
export function withDraft(memberId: string, date: string, url: string): string {
  const key = keyOf(memberId, date), draft = drafts.get(key), at = new URL(url);
  filled.set(key, new URLSearchParams(at.search));
  if (!draft) return url;
  const chosen = new URLSearchParams(draft);
  for (const entry of new Set(chosen.keys())) { at.searchParams.delete(entry); for (const value of chosen.getAll(entry)) at.searchParams.append(entry, value); }
  return at.toString();
}
