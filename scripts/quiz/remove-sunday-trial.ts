/**
 * 拿掉週日試答時用 (光佑 2026-12-13；期限 2026-12-31，docs/features/quiz.md「規劃中」)：刪掉週日的測試表單和
 * 週日的答題紀錄，以及練習表單那幾天 (平日，quiz_forms.practice = 1) 的表單和紀錄。兩者本來就不進任何統計 (server/quiz.ts notSunday)，刪掉只是把資料庫清乾淨。
 *
 *   npx tsx scripts/quiz/remove-sunday-trial.ts <資料庫檔>            # 只列出會刪幾筆
 *   npx tsx scripts/quiz/remove-sunday-trial.ts <資料庫檔> --apply    # 先備份成 <檔名>.before-sunday-cleanup-<時間>，再刪
 *
 * 後端要先停，或用後端的備份檔做。這支腳本不連任何網路。
 */
import { copyFileSync, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { notSunday } from '../../server/quiz';

// Answers first, forms last: the condition reads quiz_forms.practice, so a practice day stays known until its answers are gone.
const TABLES = ['quiz_submissions', 'quiz_send_attempts', 'quiz_forms'] as const;

export function removeSundayTrial(db: DatabaseSync, apply: boolean): Record<(typeof TABLES)[number], number> {
  const sunday = `NOT (${notSunday('task_date')})`;
  const counts = Object.fromEntries(TABLES.map((table) => [table, Number((db.prepare(`SELECT COUNT(*) AS rows FROM ${table} WHERE ${sunday}`).get() as { rows: number }).rows)])) as Record<(typeof TABLES)[number], number>;
  if (apply) {
    db.exec('BEGIN');
    try { for (const table of TABLES) db.exec(`DELETE FROM ${table} WHERE ${sunday}`); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  return counts;
}

function main(): void {
  const [path, flag] = process.argv.slice(2);
  if (!path || !existsSync(path) || (flag !== undefined && flag !== '--apply')) throw new Error('usage: remove-sunday-trial.ts <database file> [--apply]');
  const apply = flag === '--apply';
  if (apply) {
    const backup = `${path}.before-sunday-cleanup-${new Date().toISOString().replace(/[:.]/g, '')}`;
    copyFileSync(path, backup);
    console.log(`backup: ${backup}`);
  }
  const db = new DatabaseSync(path);
  try {
    const counts = removeSundayTrial(db, apply);
    for (const table of TABLES) console.log(`${table}: ${counts[table]} Sunday and practice-day rows ${apply ? 'deleted' : 'would be deleted (run again with --apply)'}`);
  } finally { db.close(); }
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/quiz/remove-sunday-trial.ts')) main();
