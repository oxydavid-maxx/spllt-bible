import type { Announcement, PastWeek, SermonBlock, SessionBlock, SundaySlot } from '../services/announcementClient';

/**
 * The notice board's words and order (維護者 2026-10-14): one 講道紀錄 card per Sunday, newest first,
 * the latest marked 上週; a session with nothing of its own folds to one line; two files of one kind
 * are numbered 「報告投影片 1、2」 rather than printing their file names.
 */

export type LinkKind = 'audio' | 'slides' | 'doc' | 'video';
export interface BoardLink { label: string; url: string; kind: LinkKind }
export interface BoardSession { label: string | null; title: string; byline: string | null; links: BoardLink[]; compact: boolean }
export interface SermonWeek { week: string; latest: boolean; sessions: BoardSession[] }

const ROLE_LABEL = { audio: '錄音', sermonSlides: '講道投影片', slides: '報告投影片', transcript: '逐字稿', sermonDoc: '教材' } as const;
const ROLE_KIND: Record<keyof typeof ROLE_LABEL, LinkKind> = { audio: 'audio', sermonSlides: 'slides', slides: 'slides', transcript: 'doc', sermonDoc: 'doc' };
const ROLE_ORDER = ['audio', 'sermonSlides', 'slides', 'transcript', 'sermonDoc'] as const;

/**
 * The youth Sunday, the same every week (維護者 2026-12-23): only the programme inside the two sessions
 * changes. A Sunday with other hours carries its own `next.slots`.
 */
export const SUNDAY_SLOTS: SundaySlot[] = [
  { start: '8:40', end: '10:10', name: '青年主日學', session: '第一堂' },
  { start: '10:30', end: '12:00', name: '青年主日崇拜', session: '第二堂' },
  { start: '12:00', end: '13:30', name: '小組時間' },
  { start: '13:30', end: '17:00', name: '下午讀書', note: '由王牌補習班老師輔導' },
];

/** The published file still says 第一堂/第二堂 (older apps read it); people see the session's name. */
export function sessionName(label: string): string {
  return SUNDAY_SLOTS.find((slot) => slot.session === label)?.name ?? label;
}

type NextSession = NonNullable<NonNullable<Announcement['next']>['sessions']>[number];
export interface SundayRow { slot: SundaySlot; session: NextSession | null }

/** The day top to bottom, or null when the file carries neither sessions nor hours, or the day is not a Sunday. */
export function sundayRows(next: NonNullable<Announcement['next']>, week: string): SundayRow[] | null {
  const sessions = next.sessions ?? [];
  if (!(sessions.length || next.slots?.length) || nextDateBlock(next.date, week)?.weekday !== '週日') return null;
  const slots = next.slots?.length ? next.slots : SUNDAY_SLOTS;
  // A session no slot has room for would vanish; then the plain list says more.
  if (sessions.some((session) => !slots.some((slot) => slot.session === session.label))) return null;
  return slots.map((slot) => ({ slot, session: sessions.find((session) => session.label === slot.session) ?? null }));
}

export function sessionLinks(session: SermonBlock | SessionBlock): BoardLink[] {
  const links: BoardLink[] = [];
  if ('materials' in session && session.materials?.length) {
    for (const role of ROLE_ORDER) {
      const files = session.materials.filter((file) => file.role === role);
      files.forEach((file, index) => links.push({ label: files.length > 1 ? `${ROLE_LABEL[role]} ${index + 1}` : ROLE_LABEL[role], url: file.url, kind: ROLE_KIND[role] }));
    }
  } else {
    const legacy: Array<[keyof typeof ROLE_LABEL, string | null | undefined]> = [['audio', session.audio], ['sermonSlides', session.sermonSlides], ['slides', session.slides], ['transcript', session.transcript]];
    for (const [role, url] of legacy) if (url) links.push({ label: ROLE_LABEL[role], url, kind: ROLE_KIND[role] });
  }
  if (session.youtube) links.push({ label: '影片', url: session.youtube, kind: 'video' });
  return links;
}

function boardSession(session: SermonBlock | SessionBlock, label: string | null): BoardSession {
  const byline = [session.speaker, session.passage].filter(Boolean).join(' · ') || null;
  const links = sessionLinks(session);
  // Nothing of its own (the usual 青少團契 Sunday): one line, its one file at the end if any.
  return { label: label && sessionName(label), title: session.title ?? '講道', byline, links, compact: !byline && links.length <= 1 && label !== null };
}

function pastSessions(week: PastWeek): BoardSession[] {
  if (week.sessions?.length) return week.sessions.map((session) => boardSession(session, week.sessions!.length > 1 ? session.label : null));
  return [boardSession({ title: week.title, speaker: week.speaker, passage: null, audio: week.audio, slides: week.slides, sermonSlides: week.sermonSlides, transcript: week.transcript, youtube: null }, null)];
}

/** Last Sunday (the announcement's own week), then the earlier ones, newest first. */
export function sermonWeeks(announcement: Announcement): SermonWeek[] {
  const weeks: SermonWeek[] = [];
  const recorded = announcement.sessions?.length ? announcement.sessions : announcement.sermon ? [{ ...announcement.sermon, label: '第一堂' }] : [];
  if (recorded.length) weeks.push({ week: announcement.week, latest: true, sessions: recorded.map((session) => boardSession(session, recorded.length > 1 ? session.label : null)) });
  const past = [...announcement.past].sort((left, right) => right.week.localeCompare(left.week));
  // Only the announcement's own week is 上週; an older week is never called that.
  for (const week of past) weeks.push({ week: week.week, latest: false, sessions: pastSessions(week) });
  return weeks;
}

export function shortWeek(week: string, today: string): string {
  const [year, month, day] = week.split('-');
  const date = `${Number(month)}/${Number(day)}`;
  return year === today.slice(0, 4) ? date : `${year}/${date}`;
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/** True once the day of an announced gathering is over (Taipei), so an old device copy is never called 下次聚會. */
export function gatheringPassed(date: string, week: string, today: string): boolean {
  const match = /^(\d{1,2})\/(\d{1,2})$/.exec(date.trim());
  if (!match) return false;
  const month = Number(match[1]);
  const year = month < Number(week.slice(5, 7)) ? Number(week.slice(0, 4)) + 1 : Number(week.slice(0, 4));
  return `${year}-${String(month).padStart(2, '0')}-${match[2].padStart(2, '0')}` < today;
}

/** The next gathering's 「10 月 / 18 / 週日」 block, from its M/D and the announcement's week. */
export function nextDateBlock(date: string, week: string): { month: string; day: string; weekday: string | null } | null {
  const match = /^(\d{1,2})\/(\d{1,2})$/.exec(date.trim());
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const weekYear = Number(week.slice(0, 4));
  const year = month < Number(week.slice(5, 7)) ? weekYear + 1 : weekYear;
  const value = new Date(Date.UTC(year, month - 1, day, 12));
  const valid = value.getUTCMonth() === month - 1 && value.getUTCDate() === day;
  return { month: `${month} 月`, day: String(day), weekday: valid ? `週${WEEKDAYS[value.getUTCDay()]}` : null };
}

/** 「主領(報告)」 → 「主領」, 「敬拜團+詩歌」 → 「敬拜團」: the roster's notes stay off the grid. */
export function shortRole(label: string): string {
  const cut = label.split(/[+＋(（]/)[0].trim();
  return cut || label;
}
