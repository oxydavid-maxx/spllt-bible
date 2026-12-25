import type { QuizLinkView } from '../../domain/quiz';

/**
 * The total just read off Google's own score page (formPageScript.ts), shown until the server has read the same answer
 * (光佑 2026-12-25「查分數太久了」). Every page that shows the day shares it. For a few minutes only: an answer sent under
 * another name or small group never becomes this member's on the server, and the server has the last word.
 */
export const FRESH_SCORE_MS = 5 * 60_000;
interface Fresh { score: number; maxScore: number; until: number }
const kept = new Map<string, Fresh>(), listeners = new Set<(overOn: string | null) => void>();
const keyOf = (memberId: string, date: string) => `${memberId}\n${date}`;
/** `overOn`: the day whose fresh score has just run out, to be asked of the server again. */
const tell = (overOn: string | null = null) => listeners.forEach((listener) => listener(overOn));

export function keepFreshScore(memberId: string, date: string, points: { score: number; maxScore: number }): void {
  kept.set(keyOf(memberId, date), { ...points, until: Date.now() + FRESH_SCORE_MS }); tell();
  setTimeout(() => tell(date), FRESH_SCORE_MS);
}
export function forgetFreshScore(memberId: string, date: string): void { if (kept.delete(keyOf(memberId, date))) tell(); }
export function subscribeFreshScore(listener: (overOn: string | null) => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }
/** What the server says, with the fresh score where the server has none yet. Give it the server's own answer, never its result. */
export function withFreshScore(memberId: string, link: QuizLinkView): QuizLinkView {
  const fresh = kept.get(keyOf(memberId, link.date));
  if (!fresh || link.score !== null || Date.now() >= fresh.until) return link;
  return { ...link, status: 'answered', score: fresh.score, maxScore: fresh.maxScore };
}
