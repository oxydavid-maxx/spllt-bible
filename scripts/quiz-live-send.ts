/**
 * scripts/quiz-live-send.ts — one real 答題 round trip, for acceptance before a release:
 * the app's own client (src/services/quizClient.ts) → a local fixture backend → a Google Form → the score read back.
 *
 * Only ever against a backend on this computer, and only the form whose answer link is given in QUIZ_FORM_URL.
 * Use the church's TEST copy of the form: every run adds one answer to that form.
 *
 *   QINGMU_DEV_TOKEN=<token> QINGMU_FIXTURE_ROSTER=two-member-week QINGMU_FIXTURE_DEFAULT_MEMBER=fixture:self \
 *     QINGMU_ADMIN_MEMBER_IDS=fixture:self QINGMU_QUIZ_TESTER_MEMBER_IDS=fixture:self QINGMU_FIXTURE_QUIZ=live \
 *     QINGMU_DB_PATH=:memory: QINGMU_SERVER_PORT=18787 npx tsx server/http.ts
 *   QUIZ_FORM_URL=<test form answer link> QUIZ_BACKEND=http://127.0.0.1:18787 QINGMU_DEV_TOKEN=<token> npx tsx scripts/quiz-live-send.ts
 */
import { createQuizClient } from '../src/services/quizClient';
import { taipeiDate } from '../src/domain/gamificationV1';

async function main(): Promise<void> {
  const backend = process.env.QUIZ_BACKEND ?? 'http://127.0.0.1:18787';
  const formUrl = process.env.QUIZ_FORM_URL;
  const token = process.env.QINGMU_DEV_TOKEN;
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(backend)) throw new Error('QUIZ_BACKEND must be a backend on this computer');
  if (!formUrl || !token) throw new Error('QUIZ_FORM_URL and QINGMU_DEV_TOKEN are required');
  const client = createQuizClient({ baseUrl: backend, token, memberId: 'fixture:self' });
  const stamp = () => new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Taipei' });
  const today = taipeiDate();

  const access = await client.getAccess();
  console.log(`[${stamp()}] access: tabs=${access.tabs.join(',')} quiz=${access.quiz}`);
  await client.setForm(today, formUrl);
  await client.saveIdentity(process.env.QUIZ_NAME ?? '聖經App驗收', process.env.QUIZ_GROUP ?? '尚未加入小組');
  const open = await client.getToday();
  console.log(`[${stamp()}] today ${open.date}: state=${open.state} scope=${open.scope} questions=${open.questions.length} identity=${open.identity.name}·${open.identity.group}`);
  if (open.state !== 'open') throw new Error(`today is ${open.state}, nothing to send`);
  // The first option of every question: some right, some wrong, so the review has something in it.
  const answers = Object.fromEntries(open.questions.map((question) => [question.id, question.options[0]]));
  console.log(`[${stamp()}] sending ${Object.keys(answers).length} answers…`);
  const done = await client.submit(open.date, answers);
  console.log(`[${stamp()}] sent: state=${done.state} score=${done.result?.score}/${done.result?.maxScore} scorePending=${done.result?.scorePending} wrong=${done.result?.wrong.length}`);
  for (const wrong of done.result?.wrong ?? []) console.log(`  ✗ ${wrong.title} | 選：${wrong.chosen} | 正確：${wrong.correct}`);
  const again = await client.submit(open.date, answers);
  console.log(`[${stamp()}] sent again (must not add an answer): score=${again.result?.score}/${again.result?.maxScore}`);
  const summary = await client.getMonthSummary(today.slice(0, 7));
  console.log(`[${stamp()}] month ${summary.month}: 讀經積分=${summary.readingPoints} 答題積分=${summary.quizPoints} 答題天數=${summary.quizDays}/${summary.formDays}`);
  console.log(`[${stamp()}] waiting dot: ${await client.isWaiting()}`);
}

main().catch((error: unknown) => { console.error(error); process.exit(1); });
