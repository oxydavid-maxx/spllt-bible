import { Script } from 'node:vm';
import { expect, it } from 'vitest';
import { FORM_PAGE_SCRIPT, readFormDraft, readFormPageEvent, readFormPoints, readScorePage } from '../../src/ui/quiz/formPageScript';
import { keepDraft, withDraft } from '../../src/ui/quiz/formDraft';

it('is a program on its own: iPhone runs it as it is, only Android wraps it in a function', () => {
  expect(() => new Script(FORM_PAGE_SCRIPT)).not.toThrow();
});
it('tells the app five things and nothing else', () => {
  expect(['qingmu:ready', 'qingmu:score https://x', 'qingmu:other', 'ready', 7].map(readFormPageEvent)).toEqual(['ready', 'score', null, null, null]);
});
it('keeps only Google’s own score page', () => {
  const page = 'https://docs.google.com/forms/d/e/1FAIpQLSd_x-y/viewscore?viewscore=AE0zAgB';
  expect([page, 'https://evil.example/forms/d/e/x/viewscore?a', `${page.replace('viewscore?', 'viewform?')}`].map((url) => readScorePage(`qingmu:score ${url}`))).toEqual([page, null, null]);
});
it('reads the total off the score page, not one question\u2019s points', () => {
  const said: string[] = []; const window: Record<string, unknown> = { ReactNativeWebView: { postMessage: (text: string) => said.push(text) } }; window.top = window;
  const part = (textContent: string, inQuestion = false, children = 0) => ({ textContent, children: { length: children }, closest: () => inQuestion ? {} : null });
  const run = (parts: unknown[]) => { said.length = 0; window.__qingmuForm = undefined; new Script(FORM_PAGE_SCRIPT).runInNewContext({ window, location: new URL('https://docs.google.com/forms/d/e/x/viewscore?viewscore=a'), document: { addEventListener() {}, querySelectorAll: () => parts } }); return [...said]; };
  expect(run([part('總分9/10', false, 1), part('1/1', true), part(' 9 / 10 ')])).toEqual(['qingmu:points 9/10', 'qingmu:score https://docs.google.com/forms/d/e/x/viewscore?viewscore=a']);
  expect(run([part('2025 1/2 讀經'), part('1/1', true)])).toEqual(['qingmu:score https://docs.google.com/forms/d/e/x/viewscore?viewscore=a']);
  expect(['qingmu:points 9/10', 'qingmu:points 7.5/10', 'qingmu:points 12/10', 'qingmu:points x', 7].map(readFormPoints)).toEqual([{ score: 9, maxScore: 10 }, { score: 7.5, maxScore: 10 }, null, null, null]);
});
it('looks at the page itself, never at a frame inside it, and never calls an error page ready', () => {
  const run = (href: string, framed: boolean) => { const said: string[] = []; const window: Record<string, unknown> = { ReactNativeWebView: { postMessage: (text: string) => said.push(text) }, scrollBy() {} }; window.top = framed ? {} : window;
    new Script(FORM_PAGE_SCRIPT).runInNewContext({ window, location: new URL(href), document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] }, setTimeout: (next: () => void) => next() }); return said; };
  expect([run('https://accounts.google.com/x', true), run('https://accounts.google.com/x', false), run('chrome-error://chromewebdata/', false), run('https://docs.google.com/forms/d/e/x/viewform', false)]).toEqual([[], ['qingmu:signin'], [], ['qingmu:ready']]);
});

it('keeps what was chosen on a form left half way, for that member and day, until it is sent (c6)', () => {
  const draft = readFormDraft('qingmu:draft entry.1=%E5%A4%A7%E8%A1%9B&entry.2=a&entry.2=b')!;
  expect([readFormDraft('qingmu:draft javascript:1'), readFormDraft('qingmu:ready')]).toEqual([null, null]);
  const url = 'https://docs.google.com/forms/d/e/F/viewform?usp=pp_url&entry.1=x&entry.9=me';
  keepDraft('m', '2027-01-06', draft);
  expect(new URL(withDraft('m', '2027-01-06', url)).searchParams.toString()).toBe('usp=pp_url&entry.9=me&entry.1=%E5%A4%A7%E8%A1%9B&entry.2=a&entry.2=b');
  expect([withDraft('other', '2027-01-06', url), withDraft('m', '2027-01-07', url)]).toEqual([url, url]);
  keepDraft('m', '2027-01-06', null);
  expect(withDraft('m', '2027-01-06', url)).toBe(url);
});

it('keeps only what the member chose: a small group changed in between is the new one', () => {
  const link = (group: string) => `https://docs.google.com/forms/d/e/F/viewform?usp=pp_url&entry.1=me&entry.2=${group}`;
  withDraft('m2', '2027-01-06', link('old'));
  keepDraft('m2', '2027-01-06', 'entry.1=me&entry.2=old&entry.3=b');
  expect(new URL(withDraft('m2', '2027-01-06', link('new'))).searchParams.toString()).toBe('usp=pp_url&entry.1=me&entry.2=new&entry.3=b');
});
