import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildFormResponse, formBaseUrl, isShortFormLink, loadForm, parseFormPage, parseScorePage, readScore, responseAccepted, scoreLink, sendFormResponse, QuizFormError, type FormFetch } from '../../server/quizForm';

// Real pages of the church's test copy of the form, read 2026-12-12; the form's address and the score token are replaced.
const fixture = (name: string) => readFileSync(new URL(`../fixtures/quiz/${name}`, import.meta.url), 'utf8');
const BASE = 'https://docs.google.com/forms/d/e/FORM_ID_PLACEHOLDER/';
const pocQuestions = JSON.parse(fixture('questions.json')) as Array<{ title: string; type: number; entry: number; options: string[] }>;

describe('讀題：FB_PUBLIC_LOAD_DATA_', () => {
  const form = parseFormPage(fixture('viewform.html'), BASE);

  it('取出每一題的 entry ID 和選項，跟 POC 實測讀回的一樣', () => {
    const expected = pocQuestions.slice(2).map((question) => ({ id: String(question.entry), title: question.title, options: question.options, required: false }));
    expect(form.questions).toEqual(expected);
    expect(form.questions).toHaveLength(10);
  });

  it('姓名、所屬小組不算題目，另外記下欄位', () => {
    expect(form.nameEntry).toBe(String(pocQuestions[0].entry));
    expect(form.groupEntry).toBe(String(pocQuestions[1].entry));
    expect(form.groupOptions).toEqual(pocQuestions[1].options);
    expect(form.groupOptions).toContain('尚未加入小組');
  });

  it('當天的經文範圍來自表單說明', () => {
    expect(form.scope).toBe('歷代志上22-24 ；提摩太後書3');
  });

  it('讀不到題目的頁面是錯誤，不是空的題目', () => {
    expect(() => parseFormPage('<html>登入</html>', BASE)).toThrowError(QuizFormError);
  });
});

describe('送出：formResponse 欄位', () => {
  const form = parseFormPage(fixture('viewform.html'), BASE);

  it('姓名、小組和每一題都是 entry.<id>', () => {
    const answers = Object.fromEntries(form.questions.map((question) => [question.id, question.options[0]]));
    const fields = buildFormResponse(form, { name: '測試者', group: '應許' }, answers);
    expect(fields.get('entry.369205000')).toBe('測試者');
    expect(fields.get('entry.1183236411')).toBe('應許');
    expect(fields.get('entry.1900622195')).toBe('簡潔節約');
    expect([...fields.keys()]).toHaveLength(12);
  });

  it('沒選的題目不送；不是選項的答案不送', () => {
    const fields = buildFormResponse(form, { name: '測試者', group: '應許' }, { '1900622195': '高大輝煌', '1993821268': '不在選項裡', '999': 'x' });
    expect([...fields.keys()]).toEqual(['entry.369205000', 'entry.1183236411', 'entry.1900622195']);
  });
});

describe('讀分：viewscore', () => {
  const form = parseFormPage(fixture('viewform.html'), BASE);

  it('回應頁的「查看分數」連結', () => {
    expect(scoreLink(fixture('response.html'), BASE)).toBe(`${BASE}viewscore?viewscore=SCORE_TOKEN_PLACEHOLDER`);
    expect(scoreLink('<a href="https://example.com/viewscore?viewscore=x">', BASE)).toBeNull();
    // Seen on the live form 2026-12-12: other parameters can come before the token.
    expect(scoreLink(`<a href="${BASE}viewscore?hl=zh-TW&amp;viewscore=TOKEN">`, BASE)).toBe(`${BASE}viewscore?hl=zh-TW&viewscore=TOKEN`);
    expect(scoreLink(`<a href="${BASE}viewscore?hl=zh-TW">`, BASE)).toBeNull();
    expect(responseAccepted(fixture('response.html'))).toBe(true);
    expect(responseAccepted(fixture('viewform.html'))).toBe(false);
  });

  it('滿分 20：18/20，答錯的那題有我選的和正確答案', () => {
    const score = parseScorePage(fixture('viewscore-20.html'), form);
    expect(score.score).toBe(18);
    expect(score.maxScore).toBe(20);
    expect(score.items).toHaveLength(10);
    const wrong = score.items.filter((item) => item.points < item.maxPoints);
    expect(wrong).toEqual([{ id: '788504642', title: '4. 在聖殿的分工分組時，大衛安排', chosen: '三萬六千人管理耶和華殿的事', correct: '六千人作官長和士師', points: 0, maxPoints: 2 }]);
    expect(score.items.every((item) => item.id !== null && form.questions.some((question) => question.id === item.id))).toBe(true);
  });

  it('滿分 10：9/10，滿分照表單，不寫死', () => {
    const score = parseScorePage(fixture('viewscore-10.html'), form);
    expect(score.score).toBe(9);
    expect(score.maxScore).toBe(10);
    expect(score.items.map((item) => item.maxPoints)).toEqual(Array(10).fill(1));
  });

  it('沒有分數的頁面是錯誤', () => {
    expect(() => parseScorePage('<html></html>')).toThrowError(QuizFormError);
  });
});

describe('表單網址', () => {
  it('只收 Google 表單的作答連結', () => {
    expect(formBaseUrl('https://docs.google.com/forms/d/e/1FAIpQLSabcdefghijklmnopqrstuvwxyz0123456789/viewform?usp=sf_link')).toBe('https://docs.google.com/forms/d/e/1FAIpQLSabcdefghijklmnopqrstuvwxyz0123456789/');
    expect(formBaseUrl('https://docs.google.com/forms/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789AbCdEf/edit')).toBeNull();
    expect(formBaseUrl('https://example.com/forms/d/e/1FAIpQLSabcdefghijklmnopqrstuvwxyz0123456789/viewform')).toBeNull();
    expect(formBaseUrl('http://docs.google.com/forms/d/e/1FAIpQLSabcdefghijklmnopqrstuvwxyz0123456789/viewform')).toBeNull();
    expect(isShortFormLink('https://forms.gle/AbCdEf123')).toBe(true);
    expect(isShortFormLink('https://evil.example/forms.gle')).toBe(false);
  });
});

describe('走一次：讀題 → 送出 → 讀分', () => {
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  const pages: FormFetch = async (url, init) => {
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body });
    const html = url.includes('/viewform') ? fixture('viewform.html') : url.includes('/formResponse') ? fixture('response.html') : fixture('viewscore-20.html');
    return { ok: true, status: 200, url, text: async () => html, headers: { get: () => null } };
  };

  it('只問表單那一個網址，POST 帶著欄位', async () => {
    const form = await loadForm(pages, `${BASE}viewform?usp=dialog`);
    const link = await sendFormResponse(pages, form, { name: '測試者', group: '應許' }, { '788504642': '三萬六千人管理耶和華殿的事' });
    const score = await readScore(pages, link!, form);
    expect(score.score).toBe(18);
    expect(calls.map((call) => `${call.method} ${call.url.split('?')[0]}`)).toEqual([`GET ${BASE}viewform`, `POST ${BASE}formResponse`, `GET ${BASE}viewscore`]);
    expect(new URLSearchParams(calls[1].body).get('entry.788504642')).toBe('三萬六千人管理耶和華殿的事');
  });

  it('表單又把題目頁送回來，就是沒收下', async () => {
    const refused: FormFetch = async (url) => ({ ok: true, status: 200, url, text: async () => fixture('viewform.html'), headers: { get: () => null } });
    const form = parseFormPage(fixture('viewform.html'), BASE);
    await expect(sendFormResponse(refused, form, { name: '測試者', group: '應許' }, {})).rejects.toMatchObject({ code: 'QUIZ_SUBMIT_REJECTED' });
  });

  it('送出後沒有回應 (斷線、逾時、5xx)：不知道表單收了沒，跟「沒收下」是兩回事', async () => {
    const form = parseFormPage(fixture('viewform.html'), BASE);
    const dropped: FormFetch = async () => { throw new Error('socket hang up'); };
    await expect(sendFormResponse(dropped, form, { name: '測試者', group: '應許' }, {})).rejects.toMatchObject({ code: 'QUIZ_SUBMIT_UNCERTAIN' });
    const status = (code: number): FormFetch => async (url) => ({ ok: false, status: code, url, text: async () => '', headers: { get: () => null } });
    await expect(sendFormResponse(status(503), form, { name: '測試者', group: '應許' }, {})).rejects.toMatchObject({ code: 'QUIZ_SUBMIT_UNCERTAIN' });
    await expect(sendFormResponse(status(400), form, { name: '測試者', group: '應許' }, {})).rejects.toMatchObject({ code: 'QUIZ_SUBMIT_REJECTED' });
  });

  it('必答旗標：姓名、小組是必答，測試表單的題目不是；設成必答就讀得到', () => {
    const html = fixture('viewform.html');
    expect(parseFormPage(html, BASE).questions.every((question) => question.required === false)).toBe(true);
    const required = html.replace('[1900622195,', '[1900622195,').replace(/(\[1900622195,\[\[.*?\]\],)0/, '$11');
    expect(parseFormPage(required, BASE).questions.map((question) => question.required).slice(0, 2)).toEqual([true, false]);
  });

  it('斷線是讀不到，不是空的題目', async () => {
    const offline: FormFetch = async () => { throw new Error('offline'); };
    await expect(loadForm(offline, `${BASE}viewform`)).rejects.toMatchObject({ code: 'QUIZ_FORM_UNREACHABLE' });
    await expect(loadForm(offline, 'https://example.com/x')).rejects.toMatchObject({ code: 'QUIZ_URL_INVALID' });
  });
});
