import { notifyAuthExpired } from './authState';
import { withClientHeaders } from './clientInfo';
import { QUIZ_2027_HEADER, readOldNames, type OldNameRow, readGroupAnswering, readMemberAccess, readQuizDay, readQuizDays, readQuizFriends, readQuizLinkView, type QuizFriend, readQuizPointsMonth, type QuizYear, type QuizLinkView, type QuizPointsMonth, readQuizGroupMismatches, readQuizIdentitySetting, type GroupAnsweringView, type MemberAccess, type QuizDayView, type QuizGroupMismatch, type QuizIdentitySetting } from '../domain/quiz';

/**
 * 答題, the 加入 screen and the invitation code (光佑 2026-12-12): the app's side of server/quiz.ts. The app never
 * talks to Google; the server sends the answers to the church's form and reads the score back.
 */
export class QuizApiError extends Error {
  /** `missing`: the numbers of the required questions left unanswered (QUIZ_REQUIRED_MISSING). */
  constructor(readonly code: string, readonly retryable: boolean, readonly status: number, readonly missing: number[] = []) { super(code); }
}

/** `groupOptions`, `groupMismatches`: the form's own small groups, and the saved groups it does not list with what was answered. */
export interface QuizFormDay { date: string; url: string | null; title: string | null; questionCount: number | null; groupOptions: string[]; groupMismatches: QuizGroupMismatch[]; }

export interface QuizClientOptions { baseUrl: string; token: string; memberId: string; fetchImpl?: typeof fetch; timeoutMs?: number; }

const object = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const invalid = () => new QuizApiError('INVALID_API_RESPONSE', false, 200);

export function createQuizClient(options: QuizClientOptions) {
  const fetchImpl = withClientHeaders(options.fetchImpl ?? fetch);
  // Sending waits for Google twice (the answer, then the score), so it gets longer than a plain read.
  async function request(path: string, init: { method?: string; body?: unknown; timeoutMs?: number } = {}): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? options.timeoutMs ?? 20_000);
    let response: Response;
    try {
      response = await fetchImpl(`${options.baseUrl}${path}`, {
        method: init.method ?? 'GET', signal: controller.signal,
        headers: { authorization: `Bearer ${options.token}`, [QUIZ_2027_HEADER]: '1', ...(init.body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      });
    } catch { throw new QuizApiError(controller.signal.aborted ? 'READ_TIMEOUT' : 'NETWORK_ERROR', true, 0); }
    finally { clearTimeout(timer); }
    if (response.status === 401) notifyAuthExpired({ memberId: options.memberId, sessionToken: options.token });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = object(object(body)?.error);
      const missing = Array.isArray(detail?.missing) ? detail.missing.filter((item): item is number => typeof item === 'number') : [];
      throw new QuizApiError(typeof detail?.code === 'string' ? detail.code : 'API_ERROR', detail?.retryable === true || response.status >= 500, response.status, missing);
    }
    return body;
  }
  const accessOf = (body: unknown): MemberAccess => {
    const item = object(body);
    if (!item) throw invalid();
    return readMemberAccess(item.access, object(item.capabilities)?.canViewAllScores === true);
  };
  const day = (body: unknown): QuizDayView => { const view = readQuizDay(body); if (!view) throw invalid(); return view; };
  const identity = (body: unknown): QuizIdentitySetting => { const view = readQuizIdentitySetting(body); if (!view) throw invalid(); return view; };
  return {
    /** What this member sees; a server from before the feature answers without it and the app stays as it was. */
    async getAccess(): Promise<MemberAccess> { return accessOf(await request('/api/me/profile', { timeoutMs: 10_000 })); },
    /**
     * 加入畫面的小組: the same list as 我的帳戶 (the latest weekday form's). Null when it cannot be read or the server
     * is from before (no such route): the screen keeps the built-in list.
     */
    async getJoinGroups(): Promise<string[] | null> {
      const body = object(await request('/api/me/join-groups', { timeoutMs: 8_000 }).catch(() => null));
      const groups = Array.isArray(body?.groupOptions) ? body.groupOptions.filter((group): group is string => typeof group === 'string' && group.length > 0) : [];
      return groups.length > 0 ? groups : null;
    },
    async join(name: string, group: string, inviteCode: string): Promise<MemberAccess> { return accessOf(await request('/api/me/join', { method: 'PUT', body: { name, group, inviteCode, ownName: true } })); },
    async enterInviteCode(inviteCode: string): Promise<MemberAccess> { return accessOf(await request('/api/me/invite', { method: 'POST', body: { inviteCode } })); },
    /** 答題 2027: the day's form with my name and small group filled in, and my score once the form has it. */
    async getLink(date: string): Promise<QuizLinkView> { const view = readQuizLinkView(await request(`/api/quiz/link?date=${date}`, { timeoutMs: 10_000 })); if (!view) throw invalid(); return view; },
    /** Back from the form: the server has it read now, then answers the same way. */
    async checkLink(date: string): Promise<QuizLinkView> { const view = readQuizLinkView(await request('/api/quiz/link', { method: 'POST', body: { date }, timeoutMs: 30_000 })); if (!view) throw invalid(); return view; },
    /** A tester's own answer of today is left out, so the day opens again. */
    async retakeToday(): Promise<QuizLinkView> { const view = readQuizLinkView(await request('/api/quiz/link/retake', { method: 'POST', body: {} })); if (!view) throw invalid(); return view; },
    async getDays(year: string): Promise<QuizYear> { const body = object(await request(`/api/quiz/days?year=${year}`, { timeoutMs: 10_000 })), days = readQuizDays(body?.days); if (!days) throw invalid(); return { days, since: typeof body?.since === 'string' ? body.since : '' }; },
    async getPoints(month: string): Promise<QuizPointsMonth> { const view = readQuizPointsMonth(await request(`/api/quiz/points?month=${month}`)); if (!view) throw invalid(); return view; },
    /** 答題提醒: on unless turned off. */
    async getAnswerReminder(): Promise<boolean> { const enabled = object(await request('/api/me/answer-reminder', {}))?.enabled; if (typeof enabled !== 'boolean') throw invalid(); return enabled; },
    async saveAnswerReminder(enabled: boolean): Promise<void> { await request('/api/me/answer-reminder', { method: 'PUT', body: { enabled } }); },
    async getFriends(): Promise<QuizFriend[]> { return readQuizFriends(await request('/api/quiz/friends', { timeoutMs: 10_000 })); },
    /** 我的小組, as 我的帳戶 shows it: the saved group, the list to choose from, and whether to choose again. */
    async getIdentity(): Promise<QuizIdentitySetting> { return identity(await request('/api/me/quiz-identity', { timeoutMs: 10_000 })); },
    /** Saves the small group alone; the name written on the form stays. */
    async saveGroup(group: string): Promise<QuizIdentitySetting> { return identity(await request('/api/me/quiz-identity', { method: 'PUT', body: { group, ownName: true } })); },
    /** 改名字 (2026-12-14): once in six months; too soon is QuizApiError NAME_CHANGE_TOO_SOON. */
    async saveName(name: string): Promise<QuizIdentitySetting> { return identity(await request('/api/me/quiz-name', { method: 'PUT', body: { name, ownName: true } })); },
    /** 改過名字的人 (an administrator): the list, and one answered. */
    async getOldNames(): Promise<OldNameRow[]> { return readOldNames(await request('/api/admin/old-names')); },
    async decideOldName(id: string, same: boolean): Promise<OldNameRow[]> { return readOldNames(await request('/api/admin/old-names', { method: 'PUT', body: { id, same } })); },
  };
}
export type QuizClient = ReturnType<typeof createQuizClient>;
