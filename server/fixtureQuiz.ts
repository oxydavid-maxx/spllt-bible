import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { FormFetch } from './quizForm';

/**
 * The fixture backend's Google Form (QINGMU_FIXTURE_QUIZ=canned): the three pages 答題 reads, answered from the saved
 * copies the unit tests use (tests/fixtures/quiz, the church's test copy of the form with its address replaced).
 * The simulator flows answer real questions and get a real score page back, and nothing ever reaches Google.
 * The saved score page says 18/20 with question 4 wrong, whatever was answered.
 */
export const FIXTURE_QUIZ_FORM_URL = 'https://docs.google.com/forms/d/e/FORM_ID_PLACEHOLDER/viewform';

export function fixtureQuizPages(directory = resolve('tests/fixtures/quiz')): FormFetch {
  const page = (name: string) => readFileSync(resolve(directory, name), 'utf8');
  return async (url) => {
    const html = url.includes('/viewform') ? page('viewform.html') : url.includes('/formResponse') ? page('response.html') : page('viewscore-20.html');
    return { ok: true, status: 200, url, text: async () => html, headers: { get: () => null } };
  };
}
