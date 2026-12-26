/**
 * 答題 and the optional invitation code (光佑 2026-12-12). Shared by the app and its server.
 *
 * The small groups are the options of the form's 所屬小組 question. The 加入 screen and 我的帳戶 both show the latest
 * weekday form's own list (server/quiz.ts quizGroupOptions, 光佑 2026-12-13); this one is the spare, for when no form
 * can be read and for a server from before. The three [青年] groups were added on 2026-12-13, spelled as on the form.
 */
export const SMALL_GROUPS = [
  '敞開', '以琳', '加百列弟兄', '加百列姊妹', '豐盛', '以斯帖', '但以理', '蒙愛', '美言', '平安', '阿爾發', '愛加倍', '路得',
  '彩虹', '活石', '好消息', '鴻磐', '應許', '起酵', '結果', '讚美', '青少契', '兒主', '晨光小組', '新十二籃小組',
  '[青年] 撒母耳', '[青年] 國女二', '[青年] 哥白尼', '尚未加入小組',
] as const;

/**
 * Where a member stands with the invitation code:
 *   legacy  — an account from before the code existed: every tab, as always
 *   pending — a new member who has not filled the 加入 screen yet
 *   reading — joined without a code: the reader only
 *   invited — joined with the code: every tab
 */
export type JoinState = 'legacy' | 'pending' | 'reading' | 'invited';
/** 答題 starts with the plan of 2027 (光佑 2026-12-26: 「答題存在，但點下去就顯示還沒有答題就好」): before it no form opens, whatever the server holds. */
export const QUIZ_STARTS = '2027-01-01';
export type AppTab = 'announcements' | 'reader' | 'quiz' | 'progress';

/** What the server lets this member see; an older server sends none of it and the app stays as it was. */
export interface MemberAccess {
  joinState: JoinState;
  tabs: AppTab[];
  /** 答題, and the 答題 side of the 積分 page, are on for this member. */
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

/**
 * Sent by an app with the 2027 答題 (光佑 2026-12-24: 「要回到大家使用的版本，不是我的測試版」). Before the launch, a tester
 * whose app does not send it is running the version everybody has, and is shown what everybody sees.
 */
export const QUIZ_2027_HEADER = 'x-qingmu-quiz-2027';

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
  /**
   * The saved small group is not on the day's form (a teacher renamed it): `identity.group` comes empty, and the
   * member is sent to 我的帳戶 to choose again. An older server sends none: false.
   */
  groupStale: boolean;
  /** 再答一次 (測試, 2027-01-01 前拿掉): a tester who has answered today may clear it and answer again. An older server sends none. */
  canRetake?: boolean;
}
/** 舊版相容: the answer of /api/me/quiz-summary, read by the app before 答題 v2 only. */
export interface QuizMonthSummary { month: string; readingPoints: number; quizPoints: number; quizDays: number; formDays: number; }

/** 我的帳戶「我的小組」 (光佑 2026-12-13): the only place the small group is changed. */
export interface QuizIdentitySetting {
  identity: QuizIdentityView; groupOptions: string[]; /** The saved group is no longer on the list: 「請重選」. */ stale: boolean;
  /** 改名字 (2026-12-14): the day the name may be changed again (once in six months); null: now. An older server sends none. */
  nameChangeFrom?: string | null;
  /** 真實姓名 (2026-12-25): false when this member has not said yet that the name is their own; an older server sends none. */
  nameConfirmed?: boolean;
}
/**
 * A saved group a day's form does not list, and what the administrator answered (null: 先不改). `applied`: the
 * answer took effect on the form's day and cannot be changed (nobody holds the old name any more).
 */
/** 改過名字的人, for an administrator: `days` LINE still had the earlier name after the change; `decided`: is it them. */
export interface OldNameRow { id: string; from: string; to: string; group: string; days: number; decided: boolean | null }
export function readOldNames(value: unknown): OldNameRow[] {
  const names = object(value)?.names;
  return (Array.isArray(names) ? names : []).map(object).flatMap((item) => item && typeof item.id === 'string' && typeof item.from === 'string' && typeof item.to === 'string'
    ? [{ id: item.id, from: item.from, to: item.to, group: typeof item.group === 'string' ? item.group : '', days: numberOrNull(item.days) ?? 0, decided: typeof item.decided === 'boolean' ? item.decided : null }] : []);
}

export interface QuizGroupMismatch { name: string; members: number; renameTo: string | null; applied: boolean; }

/** 答題 on the 積分 page's chart: `points[i]` is the running 答題積分 on the same day as the reading line's `points[i]`. */
export interface QuizScoreHistory { points: number[]; months: Array<{ month: string; points: number; answeredDays: number; formDays: number }>; }

/**
 * 一起答題 (光佑 2026-12-13): the reading card's shape with `readers` = who answered that day (null under the privacy
 * floor, Sundays not listed), prizes empty, and a third scope, my small group.
 */
export interface GroupAnsweringView {
  scope: 'main' | 'youth' | 'group';
  groupName?: string;
  /** The viewer's own small group whatever side is shown (null: none chosen), so the page needs no second read to say it. */
  myGroup: string | null;
  month: string;
  today: string;
  todayReaders: number | null;
  yesterdayReaders: number | null;
  days: Array<{ date: string; readers: number | null }>;
  monthReads: number;
  busiest: null;
  qualifyingDays: 0;
  prizes: [];
  myDaysThisMonth: 0;
  metric: 'quiz';
}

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
    groupStale: item.groupStale === true,
    canRetake: item.canRetake === true,
  };
}

export function readQuizIdentitySetting(value: unknown): QuizIdentitySetting | null {
  const item = object(value); const identity = object(item?.identity);
  if (!item || !identity) return null;
  return { identity: { name: typeof identity.name === 'string' ? identity.name : '', group: typeof identity.group === 'string' ? identity.group : null }, groupOptions: strings(item.groupOptions), stale: item.stale === true, nameChangeFrom: typeof item.nameChangeFrom === 'string' ? item.nameChangeFrom : null, ...(typeof item.nameConfirmed === 'boolean' ? { nameConfirmed: item.nameConfirmed } : {}) };
}

export function readQuizGroupMismatches(value: unknown): QuizGroupMismatch[] {
  return (Array.isArray(value) ? value : []).map(object).filter((item): item is Record<string, unknown> => item !== null && typeof item.name === 'string')
    .map((item) => ({ name: item.name as string, members: numberOrNull(item.members) ?? 0, renameTo: typeof item.renameTo === 'string' ? item.renameTo : null, applied: item.applied === true }));
}

const count = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
const countOrNull = (value: unknown): value is number | null => value === null || count(value);

export function readGroupAnswering(value: unknown): GroupAnsweringView | null {
  const item = object(value);
  if (!item || item.metric !== 'quiz' || !['main', 'youth', 'group'].includes(item.scope as string) || typeof item.month !== 'string' || typeof item.today !== 'string'
    || !countOrNull(item.todayReaders) || !countOrNull(item.yesterdayReaders) || !count(item.monthReads) || !Array.isArray(item.days)) return null;
  const days = item.days.map(object).map((day) => day && typeof day.date === 'string' && countOrNull(day.readers) ? { date: day.date, readers: day.readers } : null);
  if (days.some((day) => !day) || (item.scope === 'group' && typeof item.groupName !== 'string')) return null;
  return {
    scope: item.scope as GroupAnsweringView['scope'], ...(typeof item.groupName === 'string' ? { groupName: item.groupName } : {}),
    myGroup: typeof item.myGroup === 'string' ? item.myGroup : null, month: item.month, today: item.today,
    todayReaders: item.todayReaders, yesterdayReaders: item.yesterdayReaders, days: days as GroupAnsweringView['days'], monthReads: item.monthReads,
    busiest: null, qualifyingDays: 0, prizes: [], myDaysThisMonth: 0, metric: 'quiz',
  };
}
/** `days`: how many days the reading line has; a quiz line of another length is not drawn. */
export function readQuizScoreHistory(value: unknown, days: number): QuizScoreHistory | null {
  const item = object(value);
  if (!item || !Array.isArray(item.points) || !item.points.every(count) || item.points.length !== days || !Array.isArray(item.months)) return null;
  const months = item.months.map(object).map((month) => month && typeof month.month === 'string' && count(month.points) && count(month.answeredDays) && count(month.formDays)
    ? { month: month.month, points: month.points, answeredDays: month.answeredDays, formDays: month.formDays } : null);
  return months.some((month) => !month) ? null : { points: item.points as number[], months: months as QuizScoreHistory['months'] };
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
/** 「12/8 (二)」 from 2026-12-08. */
export function shortDateLabel(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${month}/${day} (${WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]})`;
}

/** 答題 2027 (光佑 2026-12-24): the church's form is opened, never answered inside the app (server/quizResponses.ts). */
export type QuizDayStatus = 'none' | 'open' | 'answered';
export interface QuizLinkView {
  date: string; status: QuizDayStatus; url: string | null; score: number | null; maxScore: number | null;
  /** No small group chosen yet: neither the form nor the points can know it. */
  needsGroup: boolean;
  /** The same form with 「今天讀經進度已經完成了嗎？」 answered 已經完成, for a day finished in the app (光佑 2026-12-24). Null: not asked. */
  readUrl: string | null;
  /** Google asks for a sign-in before it shows this form: it opens in the phone's browser, never inside the app. */
  signIn: boolean;
  /** What the form was filled in with: 「王小明・豐盛小組」. Empty: nothing was. */
  who: string;
}
export type QuizDays = Record<string, { status: QuizDayStatus; score: number | null }>;
/** The plan sheet's year. `since`: the day this member joined, or empty. */
export interface QuizYear { days: QuizDays; since: string }
export interface DayPoints { date: string; points: number }
export interface DayPeople { date: string; people: number }
/**
 * 積分 (光佑 2026-12-24, 第十七版): one score, the form's own total. 「我」 and a small group are points; the church is people,
 * and somebody who answers on two days is still one person. Reading has no points: it is the leaves.
 */
export interface QuizPointsMonth {
  month: string; today: string; group: string | null;
  /** Only days whose form is open; every other day has no 答題. */
  days: QuizDays;
  /** The day this member joined, when that is after 1 January: earlier squares are nobody's missed days. */
  since: string;
  /** Since 1 January. */
  myPoints: number; groupPoints: number | null;
  /** Points day by day since 1 January. Empty from an older server. */
  trend: { mine: DayPoints[]; group: DayPoints[] };
  /** How many answered on each day of this month. */
  church: DayPeople[];
  /** Different people since 1 January: day by day, and in each month. */
  people: { total: number; trend: DayPeople[]; months: Array<{ month: string; people: number }> };
  /** Days read since 1 January. */
  leaves: { mine: number; group: number; /** Where on the tree each one of the group in the app has their bough, without names, and which is the viewer's. */ places: number[]; place: number };
  /** Every small group's points, without names, always in the same order; `mine` is the viewer's own place. */
  forest: { points: number[]; mine: number | null; /** Each one's kind of tree, drawn by lot once and kept. Empty from an older server. */ kinds: number[] };
  /** 讀經積分 earned up to the end of 2026: what the paper exchange still counts. Null from an older server. */
  points2026: number | null;
  /** 舊版相容: read by the 2026-12-24 preview build. */
  reading: { myPoints: number; groupPoints: number | null; days: Record<string, { read: boolean; devotion: boolean }>; devotions: number };
}
export interface QuizFriend { memberId: string; points: number; trend: DayPoints[] }
/** 「青少」 on the church's form is 青年部 (光佑 2026-12-24), and the three [青年] groups are part of it until he decides. */
export const YOUTH_GROUP = '青年部';
export function groupLabel(group: string): string {
  return /^(\[青年\]|青少|青年部)/.test(group.replace(/\s+/g, '')) ? YOUTH_GROUP : group;
}
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const amount = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null;
export function readQuizLinkView(value: unknown): QuizLinkView | null {
  const item = record(value);
  if (!item || typeof item.date !== 'string' || (item.status !== 'none' && item.status !== 'open' && item.status !== 'answered')) return null;
  const form = (link: unknown) => typeof link === 'string' && link.startsWith('https://docs.google.com/forms/') ? link : null;
  return { date: item.date, status: item.status, url: form(item.url), readUrl: form(item.readUrl), signIn: item.signIn === true, who: typeof item.who === 'string' ? item.who : '', score: amount(item.score), maxScore: amount(item.maxScore), needsGroup: item.needsGroup === true };
}
export function readQuizDays(value: unknown): QuizDays | null {
  const days = record(value);
  return days && Object.fromEntries(Object.entries(days).flatMap(([date, day]) => { const entry = record(day); return entry && (entry.status === 'open' || entry.status === 'answered') ? [[date, { status: entry.status, score: amount(entry.score) }]] : []; }));
}
const listOf = <T,>(value: unknown, read: (item: Record<string, unknown>) => T | null): T[] => Array.isArray(value) ? value.flatMap((item) => { const entry = record(item), kept = entry && read(entry); return kept ? [kept] : []; }) : [];
const dayPoints = (value: unknown) => listOf<DayPoints>(value, (item) => { const points = amount(item.points); return typeof item.date === 'string' && points !== null ? { date: item.date, points } : null; });
const dayPeople = (value: unknown) => listOf<DayPeople>(value, (item) => { const people = amount(item.people); return typeof item.date === 'string' && people !== null ? { date: item.date, people } : null; });
export function readQuizFriends(value: unknown): QuizFriend[] {
  return listOf<QuizFriend>(record(value)?.friends, (item) => { const points = amount(item.points); return typeof item.memberId === 'string' && points !== null ? { memberId: item.memberId, points, trend: dayPoints(item.trend) } : null; });
}
export function readQuizPointsMonth(value: unknown): QuizPointsMonth | null {
  const item = record(value), days = readQuizDays(item?.days), reading = record(item?.reading), readingDays = record(reading?.days);
  if (!item || !days || !reading || !readingDays || typeof item.month !== 'string' || typeof item.today !== 'string' || !Array.isArray(item.church)) return null;
  const trend = record(item.trend), people = record(item.people), leaves = record(item.leaves), forest = record(item.forest);
  const points = Array.isArray(forest?.points) ? forest.points.map((one) => amount(one) ?? 0) : [], mine = amount(forest?.mine);
  return {
    month: item.month, today: item.today, group: typeof item.group === 'string' ? item.group : null,
    days, since: typeof item.since === 'string' ? item.since : '',
    myPoints: amount(item.myPoints) ?? 0, groupPoints: amount(item.groupPoints),
    trend: { mine: dayPoints(trend?.mine), group: dayPoints(trend?.group) },
    church: dayPeople(item.church),
    people: { total: amount(people?.total) ?? 0, trend: dayPeople(people?.trend),
      months: listOf(people?.months, (one) => { const count = amount(one.people); return typeof one.month === 'string' && count !== null ? { month: one.month, people: count } : null; }) },
    leaves: { mine: amount(leaves?.mine) ?? 0, group: amount(leaves?.group) ?? 0, places: Array.isArray(leaves?.places) ? leaves.places.map((one) => Math.max(0, amount(one) ?? 0)) : [], place: Math.max(0, amount(leaves?.place) ?? 0) },
    points2026: amount(item.points2026),
    forest: { points, mine: mine !== null && mine >= 0 && mine < points.length ? mine : null, kinds: Array.isArray(forest?.kinds) ? forest.kinds.map((one) => amount(one) ?? 0) : [] },
    reading: { myPoints: amount(reading.myPoints) ?? 0, groupPoints: amount(reading.groupPoints), devotions: amount(reading.devotions) ?? 0,
      days: Object.fromEntries(Object.entries(readingDays).map(([date, day]) => [date, { read: record(day)?.read === true, devotion: record(day)?.devotion === true }])) },
  };
}
/** This many answers mean the link was posted in LINE, even when the bot missed the post. */
export const QUIZ_ANSWERS_MEAN_POSTED = 10;
