/**
 * 答題 and the optional invitation code (光佑 2026-12-12). Shared by the app and its server.
 *
 * The small groups are the options of the form's 所屬小組 question: the 加入 screen asks before any form is
 * known, so the list lives here. A day's form may carry its own list; the server sends that one along when it has it.
 */
export const SMALL_GROUPS = [
  '敞開', '以琳', '加百列弟兄', '加百列姊妹', '豐盛', '以斯帖', '但以理', '蒙愛', '美言', '平安', '阿爾發', '愛加倍', '路得',
  '彩虹', '活石', '好消息', '鴻磐', '應許', '起酵', '結果', '讚美', '青少契', '兒主', '晨光小組', '新十二籃小組', '尚未加入小組',
] as const;

/**
 * Where a member stands with the invitation code:
 *   legacy  — an account from before the code existed: every tab, as always
 *   pending — a new member who has not filled the 加入 screen yet
 *   reading — joined without a code: the reader only
 *   invited — joined with the code: every tab
 */
export type JoinState = 'legacy' | 'pending' | 'reading' | 'invited';
export type AppTab = 'announcements' | 'reader' | 'quiz' | 'progress';

/** What the server lets this member see; an older server sends none of it and the app stays as it was. */
export interface MemberAccess {
  joinState: JoinState;
  tabs: AppTab[];
  /** 答題 and the two-number points card are on for this member. */
  quiz: boolean;
  /** Sees 先收到測試版更新 (administrators and the testers' list). */
  previewUpdates: boolean;
  /** On the testers' list: may walk through the 加入 screen again. */
  tester: boolean;
}

/**
 * Sent with a sign-in by an app that has the 加入 screen. A new member is started there only when it is present:
 * an app from before has no such screen, and its new members stay as members always were.
 */
export const JOIN_SCREEN_HEADER = 'x-qingmu-join-screen';

export const LEGACY_ACCESS: MemberAccess = Object.freeze({ joinState: 'legacy', tabs: ['announcements', 'reader', 'progress'], quiz: false, previewUpdates: false, tester: false }) as MemberAccess;

const TABS: readonly AppTab[] = ['announcements', 'reader', 'quiz', 'progress'];
const STATES: readonly JoinState[] = ['legacy', 'pending', 'reading', 'invited'];

/** Reads the access a server answered with; anything unreadable is the app as it always was. */
export function readMemberAccess(value: unknown, isAdministrator = false): MemberAccess {
  const item = value && typeof value === 'object' ? value as Record<string, unknown> : null;
  const tabs = item && Array.isArray(item.tabs) ? TABS.filter((tab) => (item.tabs as unknown[]).includes(tab)) : [];
  if (!item || !STATES.includes(item.joinState as JoinState) || !tabs.includes('reader')) return { ...LEGACY_ACCESS, previewUpdates: isAdministrator };
  return { joinState: item.joinState as JoinState, tabs, quiz: item.quiz === true && tabs.includes('quiz'), previewUpdates: item.previewUpdates === true || isAdministrator, tester: item.tester === true };
}

/** `unreadable`: signed in just now and the server never said what this member sees (src/ui/quiz/accessStore.ts). */
export type AccessStatus = 'idle' | 'loading' | 'ready' | 'error' | 'unreadable';
/** What a read that finally failed leaves on screen. `known`: the server or this phone's memory has said what the member sees. */
export function failedAccessStatus(current: AccessStatus, known: boolean, signedInHere: boolean): AccessStatus {
  if (current === 'ready') return 'ready';
  return !known && signedInHere ? 'unreadable' : 'error';
}

export function readingOnly(access: Pick<MemberAccess, 'tabs'>): boolean {
  return access.tabs.length === 1 && access.tabs[0] === 'reader';
}

export interface QuizQuestionView { id: string; title: string; options: string[]; /** The form refuses an answer without this question. */ required: boolean; }
export interface QuizWrongAnswer { title: string; options: string[]; chosen: string | null; correct: string | null; }
export interface QuizResultView {
  /** null while the form has taken the answers but the score could not be read yet, or when the form shows none. */
  score: number | null;
  maxScore: number | null;
  /** The score page could not be read; asking again reads it without sending the answers twice. */
  scorePending: boolean;
  questionCount: number;
  wrong: QuizWrongAnswer[];
}
export interface QuizWeekDay { date: string; hasForm: boolean; answered: boolean; score: number | null; maxScore: number | null; }
export interface QuizWeekView { days: QuizWeekDay[]; answeredDays: number; formDays: number; score: number; }
export interface QuizIdentityView { name: string; group: string | null; }
export interface QuizDayView {
  date: string;
  /** rest: Sunday. none: no form for the day yet. open: answer now. done: sent. unavailable: the form could not be read. */
  state: 'rest' | 'none' | 'open' | 'done' | 'unavailable';
  scope: string;
  questions: QuizQuestionView[];
  identity: QuizIdentityView;
  groupOptions: string[];
  result: QuizResultView | null;
  week: QuizWeekView;
  /**
   * An earlier send got no answer from the form: it may or may not be there. The app says so, and sends again only
   * when the member asks for it knowing the form may then hold two.
   */
  sendUncertain: boolean;
}
export interface QuizMonthSummary { month: string; readingPoints: number; quizPoints: number; quizDays: number; formDays: number; }

const object = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const numberOrNull = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null;

export function readQuizDay(value: unknown): QuizDayView | null {
  const item = object(value); const identity = object(item?.identity); const week = object(item?.week);
  if (!item || typeof item.date !== 'string' || !identity || !week || !['rest', 'none', 'open', 'done', 'unavailable'].includes(item.state as string)) return null;
  const result = object(item.result);
  return {
    date: item.date,
    state: item.state as QuizDayView['state'],
    scope: typeof item.scope === 'string' ? item.scope : '',
    questions: (Array.isArray(item.questions) ? item.questions : []).map(object).filter((question): question is Record<string, unknown> => question !== null && typeof question.id === 'string')
      .map((question) => ({ id: question.id as string, title: typeof question.title === 'string' ? question.title : '', options: strings(question.options), required: question.required === true })),
    identity: { name: typeof identity.name === 'string' ? identity.name : '', group: typeof identity.group === 'string' ? identity.group : null },
    groupOptions: strings(item.groupOptions),
    result: result ? {
      score: numberOrNull(result.score), maxScore: numberOrNull(result.maxScore), scorePending: result.scorePending === true,
      questionCount: numberOrNull(result.questionCount) ?? 0,
      wrong: (Array.isArray(result.wrong) ? result.wrong : []).map(object).filter((wrong): wrong is Record<string, unknown> => wrong !== null)
        .map((wrong) => ({ title: typeof wrong.title === 'string' ? wrong.title : '', options: strings(wrong.options), chosen: typeof wrong.chosen === 'string' ? wrong.chosen : null, correct: typeof wrong.correct === 'string' ? wrong.correct : null })),
    } : null,
    week: {
      days: (Array.isArray(week.days) ? week.days : []).map(object).filter((day): day is Record<string, unknown> => day !== null && typeof day.date === 'string')
        .map((day) => ({ date: day.date as string, hasForm: day.hasForm === true, answered: day.answered === true, score: numberOrNull(day.score), maxScore: numberOrNull(day.maxScore) })),
      answeredDays: numberOrNull(week.answeredDays) ?? 0, formDays: numberOrNull(week.formDays) ?? 0, score: numberOrNull(week.score) ?? 0,
    },
    sendUncertain: item.sendUncertain === true,
  };
}

export function readQuizMonthSummary(value: unknown): QuizMonthSummary | null {
  const item = object(value);
  if (!item || typeof item.month !== 'string') return null;
  const numbers = [item.readingPoints, item.quizPoints, item.quizDays, item.formDays].map(numberOrNull);
  if (numbers.some((number) => number === null)) return null;
  return { month: item.month, readingPoints: numbers[0]!, quizPoints: numbers[1]!, quizDays: numbers[2]!, formDays: numbers[3]! };
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
/** 「12/8 (二)」 from 2026-12-08. */
export function shortDateLabel(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${month}/${day} (${WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]})`;
}
