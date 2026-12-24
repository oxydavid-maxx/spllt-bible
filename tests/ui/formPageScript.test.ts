import { Script } from 'node:vm';
import { expect, it } from 'vitest';
import { FORM_PAGE_SCRIPT, readFormPageEvent, readScorePage } from '../../src/ui/quiz/formPageScript';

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
