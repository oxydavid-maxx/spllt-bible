/**
 * What the app does inside the church's own Google Form (光佑 2026-12-24): scrolls past the name and the 28 small groups
 * that are filled in already, tells the app when the answer was taken, and hands over what is chosen so far, which stays on this
 * phone for a form left half way (c6). It changes no answer. When Google lays the page out another way the form is still the form: it just starts at its top.
 *   ready     — the questions are there
 *   touched   — somebody chose or typed something: closing asks first
 *   submitted — the page after 提交
 *   score     — the page with the points and the right answers
 *   points    — the total written on that page, 「9/10」, so the score is there without waiting for the owner's script
 *   signin    — Google wants an account: the phone's browser takes over
 */
export type FormPageEvent = 'ready' | 'touched' | 'submitted' | 'score' | 'signin';
export const FORM_PAGE_SCRIPT = `(function () {
if (window.top !== window) return;
if (window.__qingmuForm === location.href) return; window.__qingmuForm = location.href;
var say = function (what) { try { window.ReactNativeWebView.postMessage('qingmu:' + what); } catch (e) {} };
if (!/^(docs|accounts)\\.google\\.com$/.test(location.hostname)) return;
if (location.hostname === 'accounts.google.com') { say('signin'); return; }
// The form's own pages only: a link in its text would open a page here with no address bar and no way back.
document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href]'); if (a && !/^https:\\/\\/docs\\.google\\.com\\/forms\\//.test(a.href)) { e.preventDefault(); e.stopPropagation(); } }, true);
if (/\\/viewscore/.test(location.pathname)) {
  // The total stands above the first question; each question's own points are inside its listitem.
  var total = [].slice.call(document.querySelectorAll('span,div')).find(function (e) { return e.children.length === 0 && !e.closest('[role=listitem]') && /^\\s*\\d+(\\.\\d+)?\\s*\\/\\s*\\d+(\\.\\d+)?\\s*$/.test(e.textContent); });
  if (total) say('points ' + total.textContent.replace(/\\s/g, ''));
  say('score ' + location.href); return;
}
if (/\\/formResponse/.test(location.pathname) && !document.querySelector('form[action*="formResponse"]')) {
  say('submitted');
  var link = document.querySelector('a[href*="/viewscore?"]');
  if (link) location.href = link.href;
  return;
}
var tries = 0;
(function find() {
  var items = [].slice.call(document.querySelectorAll('[role=listitem]')).filter(function (e) { return e.querySelector('[role=heading]'); });
  var at = -1;
  items.forEach(function (e, i) { if (at < 0 && /\\u5c0f\\u7d44/.test(e.querySelector('[role=heading]').innerText)) at = i; });
  var group = items[at], chosen = group && group.querySelector('[aria-checked=true]');
  // Google ticks what the link filled in a moment after the page is there.
  if ((items.length === 0 || (group && !chosen && tries < 10 && /[?&]entry\\./.test(location.search))) && tries++ < 20) { setTimeout(find, 150); return; }
  if (chosen && items[at + 1]) { items[at + 1].scrollIntoView({ block: 'start' }); window.scrollBy(0, -12); }
  say('ready');
})();
var draft = function () { setTimeout(function () { var parts = []; [].slice.call(document.querySelectorAll('input[name^="entry."],textarea[name^="entry."]')).forEach(function (e) { if (e.value && /^entry\\.\\d+$/.test(e.name)) parts.push(e.name + '=' + encodeURIComponent(e.value)); }); say('draft ' + parts.join('&')); }, 250); };
document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[role=radio],[role=checkbox],[role=option]')) { say('touched'); draft(); } }, true);
document.addEventListener('input', function () { say('touched'); draft(); }, true);
})();`;
export function readFormPageEvent(data: unknown): FormPageEvent | null {
  const what = typeof data === 'string' && data.startsWith('qingmu:') ? data.slice(7).split(' ')[0] : '';
  return (['ready', 'touched', 'submitted', 'score', 'signin'] as const).find((event) => event === what) ?? null;
}
/** `entry.1=…&entry.2=…`, the form's own way of being filled in by a link. */
export function readFormDraft(data: unknown): string | null {
  const draft = typeof data === 'string' && data.startsWith('qingmu:draft ') ? data.slice(13) : '';
  return draft.length < 8_000 && /^entry\.\d+=[^&]*(&entry\.\d+=[^&]*)*$/.test(draft) ? draft : null;
}
/** 「9/10」 on one's own score page. */
export function readFormPoints(data: unknown): { score: number; maxScore: number } | null {
  const match = typeof data === 'string' ? /^qingmu:points (\d{1,4}(?:\.\d{1,2})?)\/(\d{1,4}(?:\.\d{1,2})?)$/.exec(data) : null;
  return match && Number(match[1]) <= Number(match[2]) ? { score: Number(match[1]), maxScore: Number(match[2]) } : null;
}
/** The address of one's own 查看分數 page, to look at again; Google's own form host only. */
export function readScorePage(data: unknown): string | null {
  const url = typeof data === 'string' && data.startsWith('qingmu:score ') ? data.slice(13) : '';
  return /^https:\/\/docs\.google\.com\/forms\/(u\/\d+\/)?d\/e\/[\w-]+\/viewscore\?/.test(url) && url.length < 1500 ? url : null;
}
