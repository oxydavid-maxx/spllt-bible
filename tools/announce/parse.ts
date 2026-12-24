/** Pure listing, schedule and legacy filename helpers. Content classification lives in classify.ts. */

/** mimeType comes from the listing's file-type icon; a listing without one leaves it out. */
export interface DriveEntry { id: string; name: string; mimeType?: string }

/**
 * Entries out of Drive's embedded folder view.
 *
 * That endpoint is not documented and could change. It is parsed here, in one function, so that the
 * day it changes there is exactly one thing to fix and a test that says what it used to return.
 */
export function parseFolderListing(html: string): DriveEntry[] {
  const entries: DriveEntry[] = [];
  for (const block of html.split('id="entry-').slice(1)) {
    const quote = block.indexOf('"');
    if (quote <= 0) continue;
    const id = block.slice(0, quote);
    const title = /flip-entry-title">([^<]+)/.exec(block);
    if (!id || !title) continue;
    const type = /\/16\/type\/([^"?#\s]+)/.exec(block);
    entries.push({ id, name: decodeEntities(title[1].trim()), ...(type ? { mimeType: decodeURIComponent(type[1]) } : {}) });
  }
  return entries;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

/**
 * The week folder to build from: the most recent `YYYYMMDD` that is not in the future.
 *
 * Not simply the newest folder. Somebody preparing next Sunday early would otherwise publish next
 * week's announcement over this week's, and the people looking at it are still in this week.
 */
export function pickWeekFolder(entries: DriveEntry[], today: string): DriveEntry | null {
  const compact = today.replace(/-/g, '');
  let chosen: DriveEntry | null = null;
  for (const entry of entries) {
    if (!isSundayFolder(entry.name)) continue;
    if (entry.name > compact) continue;
    if (!chosen || entry.name > chosen.name) chosen = entry;
  }
  return chosen;
}

function isSundayFolder(name: string): boolean {
  if (!/^\d{8}$/.test(name)) return false;
  const iso = `${name.slice(0, 4)}-${name.slice(4, 6)}-${name.slice(6, 8)}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso && date.getUTCDay() === 0;
}

/**
 * Only valid Sunday folders within eight weekly intervals of the selected Sunday are history.
 * Non-Sunday event/archive folders (20260711, 20251213, 20250614) and distant Sunday archives
 * are not weekly gatherings; gaps do not pull unrelated old folders into the eight-week window.
 */
export function listWeekFolders(entries: DriveEntry[], today: string): DriveEntry[] {
  const compact = today.replace(/-/g, '');
  const selected = pickWeekFolder(entries, today);
  if (!selected) return [];
  const anchor = Date.parse(`${selected.name.slice(0, 4)}-${selected.name.slice(4, 6)}-${selected.name.slice(6, 8)}T00:00:00Z`);
  return entries
    .filter((entry) => isSundayFolder(entry.name) && entry.name <= compact && anchor - Date.parse(`${entry.name.slice(0, 4)}-${entry.name.slice(4, 6)}-${entry.name.slice(6, 8)}T00:00:00Z`) <= 8 * 7 * 86400000)
    .sort((a, b) => b.name.localeCompare(a.name));
}

/** slides is the whole-service deck (報告 included); sermonSlides is the sermon's own deck (講道). */
export type FileKind = 'slides' | 'sermonSlides' | 'audio' | 'transcript' | 'sermonDoc' | 'poster' | 'video' | 'other';

const GOOGLE_SLIDES = 'application/vnd.google-apps.presentation';
const GOOGLE_DOC = 'application/vnd.google-apps.document';

/** A deck in any of the forms it arrives in: Google Slides, an uploaded PowerPoint, or a PDF. */
function isDeck(name: string, mimeType?: string): boolean {
  if (mimeType) return mimeType === GOOGLE_SLIDES || mimeType === 'application/pdf' || /presentationml|powerpoint/.test(mimeType);
  return /\.(pptx?|pdf)$/i.test(name) || /PPT$/.test(name);
}

/**
 * What a file in the week folder is, by its name.
 *
 * Legacy fallback only: content classification is the primary route. Unknown filenames stay
 * other when the model is unavailable; this function does not guess a second session.
 */
export function classifyFile(name: string, mimeType?: string): FileKind {
  const lower = name.toLowerCase();
  if (/逐字稿/.test(name)) return 'transcript';
  // 20260920 青崇講道｜先 is the sermon's deck when it is a deck, and the manuscript (which only
  // lends the week its title) when it is a document. Only the listing's file type tells them apart.
  // The sermon recording arrives as an mp4 named 錄音 (20261115 第一堂 錄音 …主日信息….mp4): sound, not an opening film.
  if (/\.(mp4|mov|m4v)$/.test(lower)) return /錄音/.test(name) ? 'audio' : 'video';
  if (/\.(mp3|m4a|wav)$/.test(lower)) return 'audio';
  // People also call the sermon 信息, 講章 or 分享 (青崇信息1206.pptx, 20261101 青崇講章….pptx, 20261018青崇分享：舵.pptx).
  // From 11/08 to 12/24 only 講道 was known here while the content classifier was down, and seven weeks lost their deck.
  if (/講道|信息|講章|分享/.test(name) && !/報告/.test(name)) return isDeck(name, mimeType) ? 'sermonSlides' : /講道|講章/.test(name) ? 'sermonDoc' : 'other';
  if (/ppt$|\.pptx$|投影片|簡報/.test(lower) || /PPT$/.test(name)) return 'slides';
  if (mimeType === GOOGLE_SLIDES || (mimeType && /presentationml|powerpoint/.test(mimeType))) return 'slides';
  // A PDF is a poster unless it is the whole-service deck, 20261004青崇(全).pdf.
  if (/\.pdf$/.test(lower)) return /[（(]全[)）]/.test(name) ? 'slides' : 'poster';
  return 'other';
}

/** Google-native files get a 44-character id; an uploaded binary gets a shorter one. */
export function isGoogleNative(id: string): boolean {
  return id.length >= 40;
}

/** The URL that opens the file for its type; the id shape and the kind are the fallback when the listing gives no type. */
export function viewUrl(entry: DriveEntry, kind: FileKind): string {
  if (entry.mimeType === GOOGLE_SLIDES) return `https://docs.google.com/presentation/d/${entry.id}/preview`;
  if (entry.mimeType === GOOGLE_DOC) return `https://docs.google.com/document/d/${entry.id}/view`;
  if (!entry.mimeType && isGoogleNative(entry.id)) {
    if (kind === 'slides' || kind === 'sermonSlides') return `https://docs.google.com/presentation/d/${entry.id}/preview`;
    if (kind === 'transcript' || kind === 'sermonDoc') return `https://docs.google.com/document/d/${entry.id}/view`;
  }
  return `https://drive.google.com/file/d/${entry.id}/view`;
}

/**
 * The sermon title out of a file name like `20260920 青崇講道｜先｜現場逐字稿`.
 *
 * The title is what the person typed when they named the file, which is also what they announced.
 * Taking it from the deck would mean parsing a slide to recover something already written here.
 */
export function sermonTitleFromName(name: string): string | null {
  const parts = name.split('｜').map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const title = parts[1];
  return title && !/逐字稿/.test(title) ? title : null;
}

/** Excel serials count days from 1899-12-30. Sheets hands them out for every date cell. */
export function excelSerialToDate(serial: number): string | null {
  if (!Number.isFinite(serial) || serial <= 0) return null;
  const ms = Math.round(serial) * 86400000 + Date.UTC(1899, 11, 30);
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

/**
 * A headline out of a topic cell.
 *
 * The 青年啟發 tab keeps the session title and its discussion questions in one cell, separated by
 * newlines, so using the cell whole turns a four-line block into a sermon title. The first line is
 * the title as the deck announces it — 生命：這就是人生嗎？ — and the rest is material for the
 * small groups, not for a notice board.
 */
export function headline(topic: string): string {
  return String(topic ?? '').split(/\r?\n/)[0].trim();
}

export interface PlanRow { date: string; topic: string; owner: string; note: string }

/**
 * Rows out of one of the schedule tabs.
 *
 * Every tab in these workbooks shares the same first four columns — Date, Topic, Owner, Note — even
 * where the columns beside them differ, so one reader serves all of them. A row whose date does not
 * resolve is dropped rather than guessed at.
 */
export function readPlanRows(rows: string[][]): PlanRow[] {
  const out: PlanRow[] = [];
  for (const row of rows.slice(1)) {
    const date = excelSerialToDate(Number(row[0]));
    const topic = (row[1] ?? '').trim();
    if (!date || !topic) continue;
    out.push({ date, topic, owner: (row[2] ?? '').trim(), note: (row[3] ?? '').trim() });
  }
  return out;
}

/**
 * The first date the tabs list strictly after a day with its topic still blank. A blank topic beside a
 * note (停聚, 過年) in any tab may mean nobody meets, so that date is not offered.
 */
export function nextBlankDate(tabs: string[][][], after: string): string | null {
  const rows = tabs.flatMap((tab) => tab.slice(1)).map((row) => ({ date: excelSerialToDate(Number(row[0])), note: (row[3] ?? '').trim() }));
  const noted = new Set(rows.filter((row) => row.note).map((row) => row.date));
  return rows.map((row) => row.date).filter((date): date is string => Boolean(date) && date! > after && !noted.has(date)).sort()[0] ?? null;
}

/** The first scheduled thing strictly after the week being published. */
export function nextAfter(rows: PlanRow[], week: string): PlanRow | null {
  let best: PlanRow | null = null;
  for (const row of rows) {
    if (row.date <= week) continue;
    if (!best || row.date < best.date) best = row;
  }
  return best;
}

/** The row for the week being published, if the plan has one. */
export function rowFor(rows: PlanRow[], week: string): PlanRow | null {
  return rows.find((row) => row.date === week) ?? null;
}

/** A sign-up form, wherever it appears. Deck text, a note column, anywhere. */
export function findSignupUrl(text: string): string | null {
  const match = /https:\/\/forms\.gle\/[A-Za-z0-9]+/.exec(text) ?? /https:\/\/docs\.google\.com\/forms\/[^\s"'<>]+/.exec(text);
  return match ? match[0] : null;
}

/**
 * The dates a sign-up form states (`9/27`, `9／27`, `10月4日`), as `M/D`, each once, in order.
 * Digits that belong to a longer number (a URL's 2026/09/27, a time) are not dates. The daily job
 * offers a form under the next gathering only when the form names that gathering's date: the 10/4
 * notice once linked the 9/27 form, taken from that week's deck (2026-09-29).
 */
export function formDates(text: string): string[] {
  const found: string[] = [];
  const pattern = /(?<![\d/／])(1[0-2]|0?[1-9])\s*(?:[/／]|月)\s*(3[01]|[12]\d|0?[1-9])(?![\d:：])/g;
  for (const match of text.matchAll(pattern)) {
    const date = `${Number(match[1])}/${Number(match[2])}`;
    if (!found.includes(date)) found.push(date);
  }
  return found;
}

/** `9/27`, the way it is said out loud, from `2026-09-27`. */
export function shortDate(iso: string): string {
  const [, month, day] = iso.split('-');
  return `${Number(month)}/${Number(day)}`;
}
