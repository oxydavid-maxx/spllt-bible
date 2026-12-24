import { classifyWeek, fileText, parseClassification, type Classification, type ClassificationInput, type MaterialRole } from './classify';
import { fetchDriveFile, fetchFolderHtml, fetchFormText, fetchSlidesText, fetchWorkbook, lastFetchFailure } from './fetch';
import type { SundaySlot } from '../../src/services/announcementClient';
import { SUNDAY_SLOTS } from '../../src/ui/announcementModel';
import { addWebDeck, CORRECTIONS, correctRoles, correctSessions } from './corrections';
import { pptxSlideText, xlsxSheetRows } from './office';
import {
  classifyFile, type FileKind, findSignupUrl, formDates, isGoogleNative, listWeekFolders, nextAfter, nextBlankDate, parseFolderListing,
  excelSerialToDate, headline, pickWeekFolder, readPlanRows, rowFor, sermonTitleFromName, shortDate, viewUrl,
  type DriveEntry, type PlanRow,
} from './parse';

/** The notice combines public schedules with anonymously read file content; classification is optional. */

export const PARENT_FOLDER = '1eAVlDzcgbJYurIrSzSGBH59-HVDSdFmc';
export const PROGRAM_WORKBOOK = '1CNsEhyNwxZ5enGR4ACsr3U56Zgc8nHGOQK7Z_RU5XfU';
export const SUNDAY_WORKBOOK = '1XVzcYvDzIum-HEjuFWwVBJ9_ZphV4sFy3p-xneQSScU';

/** Tabs the job reads. A tab that has been renamed simply yields nothing, and its block disappears. */
const SERMON_TABS = ['中亮第一三周信息排班', '中亮第二四周青年啟發內容'];
const GATHERING_TABS = ['正慧姐青崇一三周第二堂規劃', '小丁第二四周第二堂'];
/** What the first session is on the weeks each first-session tab covers. */
const FIRST_SESSION_KIND: Record<string, string> = { 中亮第一三周信息排班: '信息', 中亮第二四周青年啟發內容: '青年啟發' };
const STANDING_TAB = '常設';
/**
 * The second session's name when nothing else names it. A planned one shows its row's topic and owner
 * (維護者, 2026-10-20: the 10-01 rule hid 吃喝玩樂躺平系列: 青年館電影院 behind 青少團契).
 */
const SECOND_SESSION_TITLE = '青少團契';

/** What older phones show for a listed Sunday whose programme is not filled in yet. */
const UNPLANNED_TITLE = '青年主日';

const PAST_WEEKS = 8;

export interface SermonBlock {
  title: string | null;
  speaker: string | null;
  passage: string | null;
  audio: string | null;
  /** The whole-service deck, shown as 報告投影片. */
  slides: string | null;
  /** The sermon's own deck, shown as 講道投影片. */
  sermonSlides?: string | null;
  transcript: string | null;
  youtube: string | null;
}

export interface SessionBlock extends SermonBlock {
  label: string;
  materials?: Array<{ name: string; role: MaterialRole; url: string }>;
}

export interface NextSession { label: string; kind: string | null; title: string; owner: string | null }

export interface Announcement {
  week: string;
  generatedAt: string;
  sermon: SermonBlock | null;
  /** First and second session; sermon remains the first for older phones. */
  sessions?: SessionBlock[];
  next: {
    date: string; topic: string; owner: string | null; signup: string | null;
    /** Both sessions of that Sunday; older phones keep reading topic and owner. */
    sessions?: NextSession[];
    /** The day's hours: when they are not the usual ones, or when no programme is filled in yet. */
    slots?: SundaySlot[];
    /** Who serves, as the roster's own column names say it. */
    roles?: Array<{ label: string; value: string }>;
  } | null;
  standing: Record<string, string> | null;
  past: Array<{ week: string; title: string | null; speaker: string | null; audio: string | null; slides: string | null; sermonSlides?: string | null; transcript: string | null; sessions?: SessionBlock[] }>;
}

function isoWeek(folderName: string): string {
  return `${folderName.slice(0, 4)}-${folderName.slice(4, 6)}-${folderName.slice(6, 8)}`;
}

/**
 * 20261220 聖誕短講 網頁簡報 is the how-to for the stage computer, with the link 光佑's phone controls.
 * Its name made it the week's 報告 deck: members opened the how-to and the real deck was left out.
 */
const isStageDoc = (entry: DriveEntry) => /網頁簡報/.test(entry.name)
  && (entry.mimeType ? entry.mimeType === 'application/vnd.google-apps.document' : isGoogleNative(entry.id));

/** One week's files, without that how-to; the log names what was left out. */
function weekEntries(html: string, log: (line: string) => void = () => undefined): DriveEntry[] {
  return parseFolderListing(html).filter((entry) => {
    if (!isStageDoc(entry)) return true;
    log(`STAGE HOW-TO LEFT OUT ${entry.name}`);
    return false;
  });
}

const isServiceDeck = (name: string) => /[（(]全[)）]|報告/.test(name);
/** Shown on a Sunday beside the sermon, never the sermon itself. */
const isSideDeck = (name: string) => /聖餐|短宣|十字路口|backup|備份/i.test(name);
/** Files of the second session say so, or belong to its reading group. */
const isSecondSessionFile = (name: string) => /第二堂|讀書會/.test(name);

/** The kind by name; a PDF carrying the speaker's name is that speaker's deck (淑君 青年館1115.pdf). */
function kindFor(entry: DriveEntry, speaker?: string | null): FileKind {
  const kind = classifyFile(entry.name, entry.mimeType);
  return kind === 'poster' && speaker && entry.name.includes(speaker) ? 'sermonSlides' : kind;
}

/** Whether a file name starts with the week's date the way people write it: 20260906, 260906, 0906 or 906. */
function namedForWeek(name: string, week: string): boolean {
  const [year, month, day] = week.split('-');
  if (!year || !month || !day) return false;
  return [`${year}${month}${day}`, `${year.slice(2)}${month}${day}`, `${month}${day}`, `${Number(month)}${day}`]
    .some((prefix) => name.startsWith(prefix) && !/\d/.test(name.charAt(prefix.length)));
}

/**
 * Links for one week's folder, and the sermon title its file names carry.
 *
 * The whole-service deck (…青崇(全)PPT) is the 報告 deck. The sermon deck is the file named 講道, or,
 * when there is none (光佑, 2026-09-26: 9/6 and 9/13 had one), another deck named with the week's
 * date — 260906 亞當與夏娃.pptx, 913健身是什麼？.pptx — while an undated one such as 岩手短宣.pptx
 * is something else shown that Sunday.
 */
export function readWeekFiles(entries: DriveEntry[], week?: string, speaker?: string | null): Omit<SermonBlock, 'speaker' | 'passage' | 'youtube'> & { deck: DriveEntry | null } {
  let audio: string | null = null;
  let sermonSlides: string | null = null;
  let transcript: string | null = null;
  let title: string | null = null;
  const decks: DriveEntry[] = [];

  for (const entry of entries) {
    const kind = kindFor(entry, speaker);
    if (kind === 'audio' && !audio) audio = viewUrl(entry, kind);
    if (kind === 'slides') decks.push(entry);
    if (kind === 'sermonSlides' && !sermonSlides) sermonSlides = viewUrl(entry, kind);
    if (kind === 'transcript' && !transcript) transcript = viewUrl(entry, kind);
    if (!title && (kind === 'sermonDoc' || kind === 'sermonSlides' || kind === 'transcript')) title = sermonTitleFromName(entry.name);
  }
  const deck = decks.find((entry) => isServiceDeck(entry.name)) ?? decks[0] ?? null;
  if (!sermonSlides && week && deck && isServiceDeck(deck.name)) {
    const others = decks.filter((entry) => entry !== deck && !isServiceDeck(entry.name) && !isSideDeck(entry.name));
    // One other deck beside the 報告 one is the sermon's even without a date (你的兄弟在哪裡_V3.pptx).
    const dated = others.find((entry) => namedForWeek(entry.name, week)) ?? (others.length === 1 ? others[0] : undefined);
    if (dated) sermonSlides = viewUrl(dated, 'sermonSlides');
  }
  return { title, audio, slides: deck ? viewUrl(deck, 'slides') : null, sermonSlides, transcript, deck };
}

function readTabs(workbook: Buffer, tabs: string[]): PlanRow[] {
  const rows: PlanRow[] = [];
  for (const tab of tabs) rows.push(...readPlanRows(xlsxSheetRows(workbook, tab)));
  return rows;
}

/** The deck, only ever for the sign-up link. Slides or an uploaded .pptx; both cost nothing to read. */
async function deckText(deck: DriveEntry | null): Promise<string | null> {
  if (!deck) return '';
  // A PDF deck carries no sign-up link this job can read; that block simply goes without one.
  if (deck.mimeType === 'application/pdf' || /\.pdf$/i.test(deck.name)) return '';
  if (deck.mimeType ? deck.mimeType === 'application/vnd.google-apps.presentation' : isGoogleNative(deck.id)) return await fetchSlidesText(deck.id);
  const binary = await fetchDriveFile(deck.id);
  return binary === null ? null : pptxSlideText(binary).join('\n');
}

function standingFrom(workbook: Buffer): Record<string, string> | null {
  const rows = xlsxSheetRows(workbook, STANDING_TAB);
  if (rows.length === 0) return null;
  const standing: Record<string, string> = {};
  for (const [key, value] of rows) {
    const name = (key ?? '').trim();
    const text = (value ?? '').trim();
    if (name && text && name !== 'key') standing[name] = text;
  }
  return Object.keys(standing).length > 0 ? standing : null;
}

/** The dated service sheet labels the speaker explicitly; program-tab owners can be a group. */
/**
 * Both sessions of one Sunday (光佑, 2026-09-27): the first from whichever first-session tab covers
 * that week (信息 on the first and third Sundays, 青年啟發 on the second and fourth). The second is
 * there when a second-session tab has a row for that Sunday, with that row's topic and owner; its note stays out.
 * Titles are the cell's first line; the rest of a 青年啟發 cell is the small-group questions.
 */
function sessionsOn(program: Buffer, date: string): NextSession[] {
  const sessions: NextSession[] = [];
  for (const tab of SERMON_TABS) {
    const row = rowFor(readPlanRows(xlsxSheetRows(program, tab)), date);
    if (row) { sessions.push({ label: '第一堂', kind: FIRST_SESSION_KIND[tab] ?? null, title: headline(row.topic), owner: row.owner || null }); break; }
  }
  for (const tab of GATHERING_TABS) {
    const row = rowFor(readPlanRows(xlsxSheetRows(program, tab)), date);
    if (row) { sessions.push({ label: '第二堂', kind: null, title: headline(row.topic) || SECOND_SESSION_TITLE, owner: row.owner || null }); break; }
  }
  return sessions;
}

/**
 * That Sunday's row of the service roster (2026服事表), under the roster's own column names, so a
 * column the church adds shows up without an app update. Empty cells and "-" (nobody that week)
 * are left out.
 */
export function rolesOn(rows: string[][], date: string): Array<{ label: string; value: string }> {
  const headerIndex = rows.findIndex((row) => row.some((cell) => cell.trim() === '日期') && row.some((cell) => cell.trim() === '講員'));
  if (headerIndex < 0) return [];
  const header = rows[headerIndex];
  const dateColumn = header.findIndex((cell) => cell.trim() === '日期');
  const row = rows.slice(headerIndex + 1).find((candidate) => excelSerialToDate(Number(candidate[dateColumn])) === date);
  if (!row) return [];
  return header.flatMap((label, index) => {
    const name = label.trim();
    const value = (row[index] ?? '').trim();
    return index === dateColumn || !name || !value || value === '-' ? [] : [{ label: name, value }];
  });
}

function speakersByWeek(workbook: Buffer): Map<string, string> {
  const rows = xlsxSheetRows(workbook, '2026服事表');
  const headerIndex = rows.findIndex((row) => row.some((cell) => cell.trim() === '日期')
    && row.some((cell) => cell.trim() === '講員'));
  if (headerIndex < 0) return new Map();
  const header = rows[headerIndex];
  const dateColumn = header.findIndex((cell) => cell.trim() === '日期');
  const speakerColumn = header.findIndex((cell) => cell.trim() === '講員');
  const speakers = new Map<string, string>();
  for (const row of rows.slice(headerIndex + 1)) {
    const date = excelSerialToDate(Number(row[dateColumn]));
    const speaker = (row[speakerColumn] ?? '').trim();
    if (date && speaker) speakers.set(date, speaker);
  }
  return speakers;
}

/**
 * The sign-up link shown under the next gathering, and a one-line account of the decision.
 *
 * The next gathering's own folder is looked at first, then this week's deck (which sometimes already
 * advertises next week). A form is offered only when its page states the next gathering's date: on
 * 2026-09-29 the 10/4 notice linked the 9/27 form, taken from the 9/27 deck. A missing, unreadable or
 * differently dated form means no link, which the phone shows as no sign-up button, never a wrong one.
 */
async function signupForNext(nextDate: string | null, folders: DriveEntry[], chosen: DriveEntry, thisWeekDeck: string): Promise<{ signup: string | null; signupCheck: string }> {
  if (!nextDate) return { signup: null, signupCheck: 'no next gathering' };
  const want = shortDate(nextDate);
  let nextWeekDeck = '';
  const nextFolder = folders.find((folder) => folder !== chosen && /^\d{8}/.test(folder.name) && isoWeek(folder.name) === nextDate);
  if (nextFolder) {
    const listing = await fetchFolderHtml(nextFolder.id);
    // The next week's folder is optional: a failure here costs only the better link, never the notice.
    if (listing !== null) nextWeekDeck = (await deckText(readWeekFiles(weekEntries(listing), nextDate).deck)) ?? '';
  }
  const candidates = [findSignupUrl(nextWeekDeck), findSignupUrl(thisWeekDeck)].filter((url, index, all): url is string => url !== null && all.indexOf(url) === index);
  if (candidates.length === 0) return { signup: null, signupCheck: 'none in the decks' };
  const rejected: string[] = [];
  for (const url of candidates) {
    const page = await fetchFormText(url);
    if (page === null) { rejected.push(`${url} unreadable`); continue; }
    const dates = formDates(page);
    if (dates.includes(want)) return { signup: url, signupCheck: `ok ${want} ${url}` };
    rejected.push(`${url} is for ${dates.length ? dates.join('、') : 'no stated date'}`);
  }
  return { signup: null, signupCheck: `omitted: next gathering ${want}; ${rejected.join('; ')}` };
}

function emptySession(label: string, title: string | null, speaker: string | null, passage: string | null): SessionBlock {
  return { label, title, speaker, passage, audio: null, slides: null, sermonSlides: null, transcript: null, youtube: null };
}

async function sessionFiles(entries: DriveEntry[], program: Buffer, week: string, speaker: string | null, options: BuildOptions): Promise<SessionBlock[]> {
  const schedule = sessionsOn(program, week);
  const firstRow = rowFor(readTabs(program, SERMON_TABS), week);
  if (schedule.length && schedule[0].label !== '第一堂') schedule.unshift({ label: '第一堂', kind: null, title: '', owner: speaker });
  const contexts = schedule.map(item => ({ ...item, context: item.label === '第二堂'
    ? GATHERING_TABS.map(tab => rowFor(readPlanRows(xlsxSheetRows(program, tab)), week)).filter(Boolean).map(row => `${headline(row!.topic)} / ${row!.owner}`).join('; ')
    : item.title }));
  if (!contexts.length) contexts.push({ label: '第一堂', kind: null, title: '', owner: speaker, context: '' });
  const sessions = contexts.map((item, index) => emptySession(item.label, item.title || null,
    index === 0 ? speaker ?? item.owner : null, index === 0 ? firstRow?.note || null : null));
  if (!entries.length) return firstRow ? sessions : [];
  const second = sessions.length > 1 ? entries.filter((entry) => isSecondSessionFile(entry.name)) : [];
  const fallback = readWeekFiles(entries.filter((entry) => !second.includes(entry)), week, speaker);
  const log = options.log ?? ((line: string) => process.stdout.write(`${line}\n`));
  let decisions: Classification | null = null;
  try {
    const files = [];
    for (const entry of entries) files.push({ ...entry, content: await fileText(entry) });
    const input = { week, sessions: contexts, files };
    decisions = await (options.classifyWeek ?? classifyWeek)(input);
    // Injectable classifiers obey the same public response boundary as the real provider.
    decisions = parseClassification(JSON.stringify(decisions), input);
  } catch (error) {
    // Filename rules remain the last-good behavior, never a publication gate; the reason is said once per week.
    log(`CLASSIFIER DOWN ${week}: ${error instanceof Error ? error.message.split('\n')[0].slice(0, 160) : 'unknown'}`);
  }
  const fallbacks = new Set(entries.filter(entry => !decisions?.files.find(item => item.id === entry.id && item.session !== null)).map(entry => entry.id));
  if (fallbacks.size === entries.length) {
    for (const entry of entries) log(`CLASSIFY FALLBACK ${entry.name}`);
    Object.assign(sessions[0], { title: fallback.title ?? sessions[0].title, audio: fallback.audio, slides: fallback.slides, sermonSlides: fallback.sermonSlides ?? null, transcript: fallback.transcript });
    if (second.length) {
      const files = readWeekFiles(second, week);
      Object.assign(sessions[1], { audio: files.audio, sermonSlides: files.sermonSlides ?? files.slides, transcript: files.transcript });
    }
    return sessions;
  }
  // The 報告 deck leads the week's slides, and a copy kept as 備份 is not offered beside its original (11/22 had four).
  const ordered = [...entries].filter((entry) => !/備份|backup/i.test(entry.name)).sort((a, b) => Number(isServiceDeck(b.name)) - Number(isServiceDeck(a.name)));
  for (const entry of ordered) {
    let decision = decisions!.files.find(item => item.id === entry.id)!;
    if (fallbacks.has(entry.id)) {
      log(`CLASSIFY FALLBACK ${entry.name}`);
      const kind = kindFor(entry, speaker);
      decision = { id: entry.id, session: 1, role: ['poster', 'video', 'other'].includes(kind) ? 'other' : kind as MaterialRole };
    }
    // A deck named 信息, 講章 or 講道, or a PDF named after the speaker, is the first session's sermon whatever the model
    // says: 11/29 青崇感恩節信息 went to the second session, and 11/15 淑君 青年館1115.pdf was kept on one run and left out on the next.
    if (kindFor(entry, speaker) === 'sermonSlides' && !isSecondSessionFile(entry.name)) decision = { ...decision, session: 1, role: 'sermonSlides' };
    if (decision.role === 'other' || decision.session === null) continue;
    const session = sessions[decision.session - 1];
    if (decision.role !== 'slides' && decision.title) session.title = decision.title;
    if (decision.role !== 'slides' && decision.speaker) session.speaker = decision.speaker;
    const url = viewUrl(entry, decision.role);
    (session.materials ??= []).push({ name: entry.name, role: decision.role, url });
    if (decision.role !== 'sermonDoc') session[decision.role] ??= url;
  }
  return sessions;
}

export interface BuildOptions {
  today: string;
  classifyWeek?: (input: ClassificationInput) => Promise<Classification>;
  log?: (line: string) => void;
  parentFolder?: string;
  /** Read-only last-good item; it supplies missing speaker metadata and preserves links after a folder failure. */
  previousWeek?: (week: string) => Announcement['past'][number] | null;
}

export async function buildAnnouncement(options: BuildOptions): Promise<{ announcement: Announcement | null; reason?: string; warnings?: string[]; signupCheck?: string; deckUnreadable?: boolean }> {
  const log = options.log ?? ((line: string) => process.stdout.write(`${line}\n`));
  const parent = options.parentFolder ?? PARENT_FOLDER;
  const html = await fetchFolderHtml(parent);
  if (html === null) return { announcement: null, reason: 'FOLDER_UNREACHABLE' };

  const folders = parseFolderListing(html);
  const chosen = pickWeekFolder(folders, options.today);
  if (!chosen) return { announcement: null, reason: 'NO_WEEK_FOLDER' };
  const week = isoWeek(chosen.name);

  const weekHtml = await fetchFolderHtml(chosen.id);
  if (weekHtml === null) return { announcement: null, reason: 'WEEK_FOLDER_UNREACHABLE' };
  const entries = weekEntries(weekHtml, log);
  const files = readWeekFiles(entries, week);

  const [program, sunday] = await Promise.all([fetchWorkbook(PROGRAM_WORKBOOK), fetchWorkbook(SUNDAY_WORKBOOK)]);
  if (program === null || sunday === null) return { announcement: null, reason: 'REQUIRED_WORKBOOK_UNREACHABLE' };
  let sermonRows: PlanRow[], gatheringRows: PlanRow[], standing: Record<string, string> | null;
  let speakers: Map<string, string>;
  try {
    sermonRows = readTabs(program, SERMON_TABS);
    gatheringRows = readTabs(program, GATHERING_TABS);
    standing = standingFrom(sunday);
    speakers = speakersByWeek(sunday);
  } catch {
    return { announcement: null, reason: 'REQUIRED_WORKBOOK_UNREADABLE' };
  }

  const thisWeekSermon = rowFor(sermonRows, week);
  // The next gathering is whatever comes after the newer of the published week and yesterday. A
  // Sunday nobody filed a folder for (10/25) must not stay "next" for the rest of the week.
  const yesterday = new Date(Date.parse(`${options.today}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
  const after = week > yesterday ? week : yesterday;
  const planned = nextAfter([...gatheringRows, ...sermonRows], after);
  // A Sunday the tabs list without a topic still meets at the usual hours (維護者 2026-12-23).
  const listed = nextBlankDate([...SERMON_TABS, ...GATHERING_TABS].map((tab) => xlsxSheetRows(program, tab)), after);
  const upcoming = listed && (!planned || listed < planned.date) ? { date: listed } : planned;
  const sessions = upcoming ? correctSessions(upcoming.date, sessionsOn(program, upcoming.date)) : [];
  // Older phones show only topic and owner: they carry the first session, or else the second.
  const headlineSession = sessions[0] ?? { title: UNPLANNED_TITLE, owner: null };
  const slots = upcoming ? CORRECTIONS[upcoming.date]?.slots ?? (sessions.length ? null : SUNDAY_SLOTS) : null;
  const roles = upcoming ? correctRoles(upcoming.date, rolesOn(xlsxSheetRows(sunday, '2026服事表'), upcoming.date)) : [];
  const currentSessions = addWebDeck(week, log, await sessionFiles(entries, program, week, speakers.get(week) ?? null, options));
  // The deck is read only for the sign-up link. 12/06–12/12 the 76 MB 報告 deck could not be
  // downloaded and the whole notice stayed on the 11/29 week for seven days (光佑 2026-12-13). Now an
  // unreadable deck only means no sign-up link from it, and the log says why it could not be read.
  const deck = await deckText(files.deck);
  const deckProblem = deck === null && files.deck ? `deck ${files.deck.name} unreadable (${lastFetchFailure() || 'unknown'})` : null;
  const found = await signupForNext(upcoming?.date ?? null, folders, chosen, deck ?? '');
  const signup = found.signup;
  const signupCheck = deckProblem ? `${found.signupCheck}; ${deckProblem}` : found.signupCheck;

  const sermon = currentSessions[0] ?? null;

  const past: Announcement['past'] = [];
  const warnings: string[] = [];
  for (const folder of listWeekFolders(folders, options.today).slice(1, PAST_WEEKS + 1)) {
    const priorWeek = isoWeek(folder.name);
    let remembered: Announcement['past'][number] | null = null;
    let cacheRead = false;
    const sameWeekCache = (): Announcement['past'][number] | null => {
      if (!cacheRead) {
        remembered = options.previousWeek?.(priorWeek) ?? null;
        cacheRead = true;
      }
      return remembered?.week === priorWeek ? remembered : null;
    };
    const speaker = speakers.get(priorWeek) ?? sameWeekCache()?.speaker ?? null;
    const listing = await fetchFolderHtml(folder.id);
    if (listing === null) {
      const lastGood = sameWeekCache();
      if (!lastGood || (!lastGood.audio && !lastGood.slides && !lastGood.sermonSlides && !lastGood.transcript && !lastGood.sessions?.some(session => session.audio || session.slides || session.sermonSlides || session.transcript || session.materials?.length))) {
        return { announcement: null, reason: `HISTORY_UNREACHABLE_WITHOUT_FALLBACK:${priorWeek}` };
      }
      past.push({ ...lastGood, speaker });
      warnings.push(`HISTORY_LAST_GOOD:${priorWeek}`);
      continue;
    }
    const priorSessions = addWebDeck(priorWeek, log, await sessionFiles(weekEntries(listing, log), program, priorWeek, speaker, options));
    const older = priorSessions[0];
    if (!older) continue;
    if (!priorSessions.some(item => item.audio || item.slides || item.sermonSlides || item.transcript || item.materials?.length)) continue;
    past.push({
      week: priorWeek, title: older.title, speaker: older.speaker,
      sessions: priorSessions,
      audio: older.audio, slides: older.slides, transcript: older.transcript,
      ...(older.sermonSlides ? { sermonSlides: older.sermonSlides } : {}),
    });
  }

  return {
    announcement: {
      week,
      generatedAt: new Date().toISOString(),
      sermon,
      ...(currentSessions.length ? { sessions: currentSessions } : {}),
      next: upcoming ? {
        date: shortDate(upcoming.date), topic: headlineSession.title, owner: headlineSession.owner, signup,
        ...(sessions.length ? { sessions } : {}),
        ...(slots ? { slots } : {}),
        ...(roles.length ? { roles } : {}),
      } : null,
      standing,
      past,
    },
    ...(warnings.length ? { warnings } : {}),
    signupCheck,
    ...(deckProblem ? { deckUnreadable: true } : {}),
  };
}
