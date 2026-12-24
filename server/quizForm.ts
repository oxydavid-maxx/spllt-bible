/**
 * 答題 talks to the church's Google Form the way a browser does (光佑 2026-12-12: no Google API, the teachers'
 * spreadsheet keeps scoring as before). Three public pages:
 *   viewform      → the questions, in the page's `FB_PUBLIC_LOAD_DATA_`
 *   formResponse  → one answer per `entry.<id>` field, name and small group included
 *   viewscore     → the link the answer page gives back; total, each question's points and the right answers
 * Nothing here is written to a log: the pages carry a member's name.
 */

export interface QuizQuestion { id: string; title: string; options: string[]; /** The form refuses an answer without this question. */ required: boolean; }
export interface QuizForm {
  /** https://docs.google.com/forms/d/e/<id>/ */
  baseUrl: string;
  title: string;
  /** The form's description line; the teachers put the day's chapters there. */
  scope: string;
  /** The short-text 姓名 field, when the form has one. */
  nameEntry: string | null;
  /** The 所屬小組 choice field and its options, when the form has one. */
  groupEntry: string | null;
  groupOptions: string[];
  questions: QuizQuestion[];
}
export interface QuizReviewItem { id: string | null; title: string; chosen: string | null; correct: string | null; points: number; maxPoints: number; }
export interface QuizScore { score: number; maxScore: number; items: QuizReviewItem[]; }

export class QuizFormError extends Error {
  constructor(readonly code: 'QUIZ_URL_INVALID' | 'QUIZ_FORM_UNREADABLE' | 'QUIZ_FORM_UNREACHABLE' | 'QUIZ_SUBMIT_REJECTED' | 'QUIZ_SUBMIT_UNCERTAIN' | 'QUIZ_SCORE_UNREADABLE') { super(code); }
}

/** The answer page's address, also as a phone with several Google accounts copies it (/forms/u/1/d/e/…). */
const FORM_PATH = /^\/forms\/(?:u\/\d+\/)?d\/e\/([A-Za-z0-9_-]{10,})\//;
/** The maker's own address (/forms/d/<id>/edit or /viewform): Google sends its /viewform on to the answer page. */
const MAKER_PATH = /^\/forms\/(?:u\/\d+\/)?d\/(?!e\/)([A-Za-z0-9_-]{10,})(?:\/|$)/;
const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (text: string) => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
  if (name[0] === '#') return String.fromCodePoint(name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1)));
  return entities[name.toLowerCase()] ?? whole;
});
const plain = (html: string) => decode(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
/** Titles are compared without spacing: the score page and the form data space the same title differently. */
const titleKey = (title: string) => title.replace(/\s+/g, '');

/** The address a member answers at, from whatever an administrator pasted; null when it is not a Google Form answer link. */
export function formBaseUrl(pasted: string): string | null {
  let url: URL;
  try { url = new URL(pasted.trim()); } catch { return null; }
  if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com') return null;
  const id = url.pathname.match(FORM_PATH)?.[1];
  return id ? `https://docs.google.com/forms/d/e/${id}/` : null;
}

/** A link that has to be followed once to reach the answer page (a forms.gle short link, or the maker's own); null for anything else. */
export function linkToFollow(pasted: string): string | null {
  let url: URL;
  try { url = new URL(pasted.trim()); } catch { return null; }
  if (url.protocol !== 'https:') return null;
  if (url.hostname === 'forms.gle') return url.pathname.length > 1 ? url.href : null;
  const id = url.hostname === 'docs.google.com' ? url.pathname.match(MAKER_PATH)?.[1] : undefined;
  return id ? `https://docs.google.com/forms/d/${id}/viewform` : null;
}

export function parseFormPage(html: string, baseUrl: string): QuizForm {
  const raw = html.match(/FB_PUBLIC_LOAD_DATA_\s*=\s*([\s\S]*?);\s*<\/script>/)?.[1];
  let data: unknown;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  const body = Array.isArray(data) ? data[1] : null;
  const items = Array.isArray(body) ? body[1] : null;
  if (!Array.isArray(body) || !Array.isArray(items)) throw new QuizFormError('QUIZ_FORM_UNREADABLE');
  const form: QuizForm = { baseUrl, title: typeof body[8] === 'string' ? body[8] : '', scope: typeof body[0] === 'string' ? body[0].trim() : '', nameEntry: null, groupEntry: null, groupOptions: [], questions: [] };
  for (const item of items) {
    if (!Array.isArray(item) || !Array.isArray(item[4]) || !Array.isArray(item[4][0])) continue;
    const title = typeof item[1] === 'string' ? item[1].trim() : '';
    const type = item[3];
    const entry = item[4][0];
    const id = String(entry[0]);
    const options = Array.isArray(entry[1]) ? entry[1].map((option: unknown) => Array.isArray(option) && typeof option[0] === 'string' ? option[0] : '').filter(Boolean) : [];
    // Type 0 is a short answer; 2 (one choice) and 3 (drop-down) carry options.
    if (type === 0 && !form.nameEntry && /姓名|名字|name/i.test(title)) form.nameEntry = id;
    else if (options.length > 0 && !form.groupEntry && /小組/.test(title)) { form.groupEntry = id; form.groupOptions = options; }
    else if (options.length > 0 && (type === 2 || type === 3)) form.questions.push({ id, title, options, required: entry[2] === 1 });
  }
  if (form.questions.length === 0) throw new QuizFormError('QUIZ_FORM_UNREADABLE');
  return form;
}

/** The fields of one answer, in the form's own order: name, small group, then each answered question. */
export function buildFormResponse(form: QuizForm, identity: { name: string; group: string }, answers: Readonly<Record<string, string>>): URLSearchParams {
  const fields = new URLSearchParams();
  if (form.nameEntry) fields.set(`entry.${form.nameEntry}`, identity.name);
  if (form.groupEntry) fields.set(`entry.${form.groupEntry}`, identity.group);
  for (const question of form.questions) {
    const answer = answers[question.id];
    if (answer !== undefined && question.options.includes(answer)) fields.set(`entry.${question.id}`, answer);
  }
  return fields;
}

/** The 查看分數 link on the page a sent answer comes back with; null when the form shows no score. */
export function scoreLink(responseHtml: string, baseUrl: string): string | null {
  // The link's query can carry other parameters before the token (a language, for one), so only the token is required.
  for (const match of responseHtml.matchAll(/href="([^"]*\/viewscore\?[^"]*)"/g)) {
    const url = decode(match[1]);
    if (url.startsWith(`${baseUrl}viewscore?`) && /[?&]viewscore=[^&]+/.test(url)) return url;
  }
  return null;
}

/** A sent answer comes back as a page without the form; the form again means Google refused it. */
export function responseAccepted(responseHtml: string): boolean {
  return !/<form[^>]+formResponse/i.test(responseHtml);
}

export function parseScorePage(html: string, form?: Pick<QuizForm, 'questions'>): QuizScore {
  const sections = html.split('role="listitem"');
  // The total sits above the first question; the full mark is whatever the form says (10, 20, …), never assumed.
  const total = sections[0].match(/>\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*</);
  if (!total) throw new QuizFormError('QUIZ_SCORE_UNREADABLE');
  const byTitle = new Map((form?.questions ?? []).map((question) => [titleKey(question.title), question.id]));
  const items: QuizReviewItem[] = [];
  for (const section of sections.slice(1)) {
    const points = section.match(/role="note"[^>]*>\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*</);
    if (!points) continue; // name and small group carry no points
    const headings = [...section.matchAll(/role="heading"[^>]*>([\s\S]*?)<\/div>/g)];
    const title = headings[0] ? plain(headings[0][1]) : '';
    const sent = section.match(/name="entry\.(\d+)"\s+value="([^"]*)"/);
    // A second heading opens the 正確答案 block; the option marked there is the right one.
    const answerBlock = headings[1] ? section.slice(headings[1].index) : '';
    const correct = [...answerBlock.matchAll(/aria-label="([^"]*)"[^>]*role="radio"/g)].map((match) => decode(match[1]));
    items.push({
      id: sent?.[1] ?? byTitle.get(titleKey(title)) ?? null,
      title,
      chosen: sent ? decode(sent[2]) : null,
      correct: correct.length > 0 ? correct.join('、') : null,
      points: Number(points[1]),
      maxPoints: Number(points[2]),
    });
  }
  return { score: Number(total[1]), maxScore: Number(total[2]), items };
}

export type FormFetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string; redirect?: 'follow' | 'manual'; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; url: string; text(): Promise<string>; headers: { get(name: string): string | null } }>;

const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; QingmuBible)', 'accept-language': 'zh-TW,zh;q=0.9' };
const TIMEOUT_MS = 15_000;

async function page(fetchPage: FormFetch, url: string, init: Parameters<FormFetch>[1], failure: QuizFormError['code']): Promise<{ html: string; url: string }> {
  try {
    const response = await fetchPage(url, { ...init, headers: { ...HEADERS, ...init?.headers }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new QuizFormError(failure);
    return { html: await response.text(), url: response.url || url };
  } catch (error) {
    throw error instanceof QuizFormError ? error : new QuizFormError('QUIZ_FORM_UNREACHABLE');
  }
}

/** Reads the form an administrator pasted. Only Google's form host is ever asked. */
export async function loadForm(fetchPage: FormFetch, pasted: string): Promise<QuizForm> {
  let baseUrl = formBaseUrl(pasted);
  const follow = baseUrl ? null : linkToFollow(pasted);
  if (follow) {
    // The short link answers with a redirect; only its Location is read, and it must be a form answer link.
    let location: string | null = null;
    try {
      const response = await fetchPage(follow, { method: 'GET', redirect: 'manual', headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
      location = response.headers.get('location');
    } catch { throw new QuizFormError('QUIZ_FORM_UNREACHABLE'); }
    baseUrl = location ? formBaseUrl(location) : null;
  }
  if (!baseUrl) throw new QuizFormError('QUIZ_URL_INVALID');
  const { html } = await page(fetchPage, `${baseUrl}viewform?hl=zh-TW`, { method: 'GET' }, 'QUIZ_FORM_UNREACHABLE');
  return parseFormPage(html, baseUrl);
}

/**
 * Sends one answer. Resolves with the score link (null when the form shows none). Two different failures:
 *   QUIZ_SUBMIT_REJECTED  — Google answered and did not take it (a 4xx, or the form again): nothing was recorded there.
 *   QUIZ_SUBMIT_UNCERTAIN — no answer came back (timeout, dropped connection, a 5xx): Google may have recorded it.
 * The caller must never send again by itself after the second.
 */
export async function sendFormResponse(fetchPage: FormFetch, form: QuizForm, identity: { name: string; group: string }, answers: Readonly<Record<string, string>>): Promise<string | null> {
  let html: string;
  try {
    const response = await fetchPage(`${form.baseUrl}formResponse`, {
      method: 'POST',
      headers: { ...HEADERS, 'content-type': 'application/x-www-form-urlencoded' },
      body: buildFormResponse(form, identity, answers).toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status >= 400 && response.status < 500) throw new QuizFormError('QUIZ_SUBMIT_REJECTED');
    if (!response.ok) throw new QuizFormError('QUIZ_SUBMIT_UNCERTAIN');
    html = await response.text();
  } catch (error) {
    throw error instanceof QuizFormError ? error : new QuizFormError('QUIZ_SUBMIT_UNCERTAIN');
  }
  if (!responseAccepted(html)) throw new QuizFormError('QUIZ_SUBMIT_REJECTED');
  return scoreLink(html, form.baseUrl);
}

export async function readScore(fetchPage: FormFetch, link: string, form: Pick<QuizForm, 'questions'>): Promise<QuizScore> {
  const { html } = await page(fetchPage, link, { method: 'GET' }, 'QUIZ_SCORE_UNREADABLE');
  return parseScorePage(html, form);
}
