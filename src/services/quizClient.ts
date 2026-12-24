import { notifyAuthExpired } from './authState';
import { withClientHeaders } from './clientInfo';
import { readGroupAnswering, readMemberAccess, readQuizDay, readQuizLinkView, readQuizPointsMonth, type QuizLinkView, type QuizPointsMonth, readQuizGroupMismatches, readQuizIdentitySetting, type GroupAnsweringView, type MemberAccess, type QuizDayView, type QuizGroupMismatch, type QuizIdentitySetting } from '../domain/quiz';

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
        headers: { authorization: `Bearer ${options.token}`, ...(init.body === undefined ? {} : { 'content-type': 'application/json' }) },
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
    async join(name: string, group: string, inviteCode: string): Promise<MemberAccess> { return accessOf(await request('/api/me/join', { method: 'PUT', body: { name, group, inviteCode } })); },
    async enterInviteCode(inviteCode: string): Promise<MemberAccess> { return accessOf(await request('/api/me/invite', { method: 'POST', body: { inviteCode } })); },
    async replayJoin(): Promise<MemberAccess> { return accessOf(await request('/api/me/join/replay', { method: 'POST', body: {} })); },
    /** 答題 2027: the day's form with my name and small group filled in, and my score once the form has it. */
    async getLink(date: string): Promise<QuizLinkView> { const view = readQuizLinkView(await request(`/api/quiz/link?date=${date}`, { timeoutMs: 10_000 })); if (!view) throw invalid(); return view; },
    /** Back from the form: the server has it read now, then answers the same way. */
    async checkLink(date: string): Promise<QuizLinkView> { const view = readQuizLinkView(await request('/api/quiz/link', { method: 'POST', body: { date }, timeoutMs: 30_000 })); if (!view) throw invalid(); return view; },
    async getPoints(month: string): Promise<QuizPointsMonth> { const view = readQuizPointsMonth(await request(`/api/quiz/points?month=${month}`)); if (!view) throw invalid(); return view; },
    async getToday(): Promise<QuizDayView> { return day(await request('/api/quiz/today')); },
    /** 再答一次 (測試): a tester's own answer for the day is cleared; the day comes back open. */
    async retake(date: string): Promise<QuizDayView> { return day(await request(`/api/quiz/${date}/retake`, { method: 'POST', body: {} })); },
    async isWaiting(): Promise<boolean> { return object(await request('/api/quiz/status'))?.waiting === true; },
    /**
     * `resend`: the member was told an earlier send may already be on the form and asked to send again. The server
     * waits for the form three times at most (the questions, the answer, the score: 15 s each), so this waits longer.
     */
    async submit(date: string, answers: Record<string, string>, resend = false): Promise<QuizDayView> { return day(await request(`/api/quiz/${date}/answers`, { method: 'POST', body: resend ? { answers, resend: true } : { answers }, timeoutMs: 50_000 })); },
    /**
     * 一起答題: `auto` on the first load (my small group when I have one, otherwise my own side; the answer's `scope`
     * says which), then the side tapped. One read, in place of the reading card's.
     */
    async getGroupAnswering(month: string, side: 'auto' | GroupAnsweringView['scope']): Promise<GroupAnsweringView> {
      const view = readGroupAnswering(await request(`/api/points/group?metric=quiz&side=${side}&month=${month}`, { timeoutMs: 8_000 }));
      if (!view) throw invalid();
      return view;
    },
    /** 我的小組, as 我的帳戶 shows it: the saved group, the list to choose from, and whether to choose again. */
    async getIdentity(): Promise<QuizIdentitySetting> { return identity(await request('/api/me/quiz-identity', { timeoutMs: 10_000 })); },
    /** Saves the small group alone; the name written on the form stays. */
    async saveGroup(group: string): Promise<QuizIdentitySetting> { return identity(await request('/api/me/quiz-identity', { method: 'PUT', body: { group } })); },
    /** 改名字 (2026-12-14): once in six months; too soon is QuizApiError NAME_CHANGE_TOO_SOON. */
    async saveName(name: string): Promise<QuizIdentitySetting> { return identity(await request('/api/me/quiz-name', { method: 'PUT', body: { name } })); },
    async listForms(from: string, to: string): Promise<QuizFormDay[]> {
      const days = object(await request(`/api/admin/quiz-forms?from=${from}&to=${to}`))?.days;
      if (!Array.isArray(days)) throw invalid();
      return days.map(object).filter((item): item is Record<string, unknown> => item !== null && typeof item.date === 'string')
        .map((item) => ({ date: item.date as string, url: typeof item.url === 'string' ? item.url : null, title: typeof item.title === 'string' ? item.title : null, questionCount: typeof item.questionCount === 'number' ? item.questionCount : null,
          groupOptions: Array.isArray(item.groupOptions) ? item.groupOptions.filter((group): group is string => typeof group === 'string') : [], groupMismatches: readQuizGroupMismatches(item.groupMismatches) }));
    },
    /** The list is read again afterwards: it says which saved small groups the pasted form does not list. */
    async setForm(date: string, url: string): Promise<void> { await request(`/api/admin/quiz-forms/${date}`, { method: 'PUT', body: { url }, timeoutMs: 30_000 }); },
    /**
     * 「確認對應」: the whole answer for the form of `date`, each old name 「改成」 one of that form's groups from that
     * day on, or `to` null (先不改). Refused whole with GROUP_RENAME_APPLIED (409) when one is already in effect.
     */
    async setGroupRenames(date: string, renames: ReadonlyArray<{ from: string; to: string | null }>): Promise<void> { await request(`/api/admin/quiz-forms/${date}/group-renames`, { method: 'PUT', body: { renames } }); },
    async removeForm(date: string): Promise<void> { await request(`/api/admin/quiz-forms/${date}`, { method: 'DELETE' }); },
  };
}
export type QuizClient = ReturnType<typeof createQuizClient>;
