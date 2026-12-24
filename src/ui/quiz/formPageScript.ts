/**
 * What the app does inside the church's own Google Form (光佑 2026-12-24): scrolls past the name and the 28 small groups
 * that are filled in already, tells the app when the answer was taken, and nothing else. It changes no answer and reads
 * none. When Google lays the page out another way the form is still the form: it just starts at its top.
 *   ready     — the questions are there
 *   touched   — somebody chose or typed something: closing asks first
 *   submitted — the page after 提交
 *   score     — the page with the points and the right answers
 *   signin    — Google wants an account: the phone's browser takes over
 */
export type FormPageEvent = 'ready' | 'touched' | 'submitted' | 'score' | 'signin';
export const FORM_PAGE_SCRIPT = `
if (window.__qingmuForm === location.href) return; window.__qingmuForm = location.href;
var say = function (what) { try { window.ReactNativeWebView.postMessage('qingmu:' + what); } catch (e) {} };
if (location.hostname === 'accounts.google.com') { say('signin'); return; }
if (/\\/viewscore/.test(location.pathname)) { say('score'); return; }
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
  if (items.length === 0 && tries++ < 20) { setTimeout(find, 150); return; }
  if (chosen && items[at + 1]) { items[at + 1].scrollIntoView({ block: 'start' }); window.scrollBy(0, -12); }
  say('ready');
})();
document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[role=radio],[role=checkbox],[role=option]')) say('touched'); }, true);
document.addEventListener('input', function () { say('touched'); }, true);
`;
export function readFormPageEvent(data: unknown): FormPageEvent | null {
  const what = typeof data === 'string' && data.startsWith('qingmu:') ? data.slice(7) : '';
  return (['ready', 'touched', 'submitted', 'score', 'signin'] as const).find((event) => event === what) ?? null;
}
