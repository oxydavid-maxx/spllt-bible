import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { CHOICES, GROUP_NAME, SIDE_NAME } from '../../src/ui/congregation/congregationCopy';

/**
 * 青年牧區 (光佑 2026-12-13): the 牧區 was renamed, so what a member reads says 「青年」, never 「青少」. The stored
 * code `youth`, the API and the saved data stay as they were.
 *
 * What is checked: every string the app or the server could show or send — string literals, template literals and
 * JSX text in src/, server/ and app/. Comments are not strings and are not checked (they may quote what someone
 * said on a date). The only strings allowed to keep 「青少」 are names that live outside this repo, where renaming
 * our copy would make it stop matching:
 */
const OUTSIDE_NAMES: Record<string, string> = {
  青少契: 'a small group on the church form (所屬小組); a group is named by the form',
  青少牧區公告: 'how the LINE group is named; the server recognises it by that name (server/lineGroups.ts)',
  青少獎品: 'the tab in the 獎品與兌換 Google Sheet that the 同工 edit (tools/rewards/reward-sheet.gs)',
};

const root = join(__dirname, '..', '..');
const sourceFiles = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  if (statSync(path).isDirectory()) return sourceFiles(path);
  return /\.(ts|tsx)$/.test(name) ? [path] : [];
});

/** Each string or JSX text in a file that says 青少, with its line. */
function shownText(path: string): Array<{ line: number; text: string }> {
  const text = readFileSync(path, 'utf8');
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, /\.tsx/.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: Array<{ line: number; text: string }> = [];
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node) || ts.isJsxText(node)) {
      const value = ts.isJsxText(node) ? node.text : node.text;
      if (value.includes('青少')) found.push({ line: file.getLineAndCharacterOfPosition(node.getStart()).line + 1, text: value });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

describe('青年牧區：畫面和後端送出的字不寫「青少」', () => {
  it('src、server、app 的字串只剩外面的名稱', () => {
    const offending = ['src', 'server', 'app'].flatMap((dir) => sourceFiles(join(root, dir)))
      .flatMap((path) => shownText(path).map((item) => ({ ...item, path: relative(root, path).split('\\').join('/') })))
      .filter((item) => !Object.keys(OUTSIDE_NAMES).includes(item.text));
    expect(offending).toEqual([]);
  });

  // 青年堂 (光佑 2026-12-14「把青年改成青年堂。e.g., 我在青年堂聚會」).
  it('畫面寫「青年堂」；選聚會的地方小字寫牧區全名', () => {
    expect(SIDE_NAME.youth).toBe('青年堂');
    expect(GROUP_NAME.youth).toBe('青年堂');
    expect(CHOICES.find((choice) => choice.value === 'youth')).toEqual({ value: 'youth', name: '青年堂', detail: '青年牧區：國中、高中、大專' });
  });

  it('這條守衛抓得到字串和 JSX 文字，不管註解', () => {
    const sample = join(root, 'tests', 'fixtures', 'youthNameSample.tsx.txt');
    expect(shownText(sample).map((item) => item.text.trim())).toEqual(['青少', '我在青少聚會', '青少一起讀經']);
  });
});
