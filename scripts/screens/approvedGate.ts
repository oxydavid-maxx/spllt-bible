// Nothing is published until every page of the approved design was laid beside what the app really draws
// (光佑 2026-12-24:「除非有技術、記憶體或速度的困難，不然我們應該是 exactly follow 我們的 plan」).
//
//   node scripts/screens/render.cjs --scene approved --today 2027-02-17 --pages <ids> --out <folder>
//   then whoever compared them (not whoever built them) writes <folder>/compared.json: { "tree": "<git rev-parse HEAD:src>", "pages": { "b2": { "result": "same" },
//     "d13": { "result": "different", "why": "memory", "what": "…", "told": "<where the maintainer was told>" } } }
//
// The folder also holds one picture for each page (<id>.png). It stays outside the repo; ota-update.ts reads it from
// QINGMU_COMPARED_DIR and stops when a page is missing, was compared on other code, or differs for any other reason.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const REASONS = ['technical', 'memory', 'speed', 'owner'];
export interface Compared { tree?: string; pages?: Record<string, { result?: string; why?: string; what?: string; told?: string }> }

/** What is still missing, one line each; empty: every page was compared and matches, or differs for an allowed reason he was told. */
export function approvedProblems(pages: readonly string[], compared: Compared, tree: string, hasPicture: (page: string) => boolean): string[] {
  if (compared.tree !== tree) return ['並排比對不是這一版程式做的：重畫、重比一次'];
  return pages.flatMap((page) => {
    const one = compared.pages?.[page];
    if (!one) return [`${page}：沒有比`];
    if (!hasPicture(page)) return [`${page}：沒有 App 畫面`];
    if (one.result === 'same') return [];
    if (one.result !== 'different') return [`${page}：沒有寫 same 或 different`];
    if (!REASONS.includes(one.why ?? '')) return [`${page}：跟定案不同，理由只能是技術、記憶體、速度，或光佑自己改的`];
    return one.what && one.told ? [] : [`${page}：跟定案不同，要寫哪裡不同、在哪裡告訴過他`];
  });
}

export function checkApproved(root: string, folder = process.env.QINGMU_COMPARED_DIR): string[] {
  const { pages } = JSON.parse(readFileSync(join(root, 'scripts/screens/approved.json'), 'utf8')) as { pages: string[] };
  const file = folder ? join(folder, 'compared.json') : '';
  if (!folder || !existsSync(file)) return ['沒有並排比對的結果：先畫出每一頁、跟定案圖比，再設 QINGMU_COMPARED_DIR (scripts/screens/approvedGate.ts)'];
  const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
  if (git('status', '--porcelain', '--', 'src', 'app')) return ['src 或 app 還有沒 commit 的改動'];
  const drawn = join(folder, 'drawn.json');
  if (!existsSync(drawn) || (JSON.parse(readFileSync(drawn, 'utf8')) as Compared).tree !== git('rev-parse', 'HEAD:src')) return ['這些畫面不是這一版程式畫的：commit 以後重畫'];
  return approvedProblems(pages, JSON.parse(readFileSync(file, 'utf8')) as Compared, git('rev-parse', 'HEAD:src'), (page) => existsSync(join(folder, `${page}.png`)));
}
