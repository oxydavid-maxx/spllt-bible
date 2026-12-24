import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { groupLabel } from '../../src/domain/quiz';

const SCRIPT = readFileSync(new URL('../../tools/quiz/quiz-responses.gs', import.meta.url), 'utf8');

function run(answer: { code: number; rows?: unknown[] }) {
  const store = new Map<string, string>(), cells = new Map<string, unknown>(), text = new Set<number>();
  let made = 0, max = 3;
  const sheet = {
    getMaxRows: () => max, insertRowsAfter: (_: number, count: number) => { max += count; }, setFrozenRows: () => undefined, clearContents: () => cells.clear(),
    getRange: (row: number, column: number, height = 1) => {
      if (row + height - 1 > max) throw new Error('Range exceeds sheet rows');
      const range = {
        setValue: (value: unknown) => { cells.set(`${row},${column}`, value); return range; },
        setValues: (values: unknown[][]) => { values.forEach((line, y) => line.forEach((value, x) => cells.set(`${row + y},${column + x}`, value))); return range; },
        setFontWeight: () => range, setNumberFormat: () => { for (let y = 0; y < height; y += 1) text.add(row + y); return range; },
      };
      return range;
    },
  };
  const context: Record<string, unknown> = {
    console: { log: () => undefined }, identityToken: () => 't',
    PropertiesService: { getScriptProperties: () => ({ getProperty: (key: string) => store.get(key) ?? null, setProperty: (key: string, value: string) => store.set(key, value) }) },
    SpreadsheetApp: { create: () => { made += 1; return { getId: () => 'S' }; }, openById: () => ({ getSheets: () => [sheet] }) },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => answer.code, getContentText: () => JSON.stringify({ today: '2027-01-06', rows: answer.rows }) }) },
  };
  runInNewContext(SCRIPT, context);
  const line = (row: number) => [1, 2, 3, 4].map((column) => cells.get(`${row},${column}`));
  return { call: (name: string) => (context[name] as (value?: string) => unknown)(), label: context.quizGroupLabel as (group: string) => string, line, text, made: () => made, cells };
}

describe('答題統計 for the small-group leaders', () => {
  it('makes one sheet, writes one line a person and calls 青少 青年部', () => {
    const f = run({ code: 200, rows: [{ group: '應許小組', name: '甲', days: 2, points: 17 }, { group: '青少', name: '=乙', days: 1, points: 6 }] });
    f.call('syncQuizStats'); expect(f.cells.size).toBe(0); // not set up: nothing happens
    f.call('setupQuizStats'); f.call('setupQuizStats');
    expect(f.made()).toBe(1);
    expect([f.line(2), f.line(3), f.line(4)]).toEqual([['小組', '名字', '答了幾天', '答題積分'], ['應許小組', '甲', 2, 17], ['青年部', '=乙', 1, 6]]);
    expect(f.text.has(4)).toBe(true);
    for (const group of ['青少', '青年部', '[青年] 甲', '應許小組', '']) expect(f.label(group)).toBe(groupLabel(group));
  });
  it('keeps the last page when the server does not answer well, and people who left go away', () => {
    const answer = { code: 200, rows: [{ group: '甲', name: '一', days: 1, points: 1 }, { group: '甲', name: '二', days: 1, points: 1 }] as unknown[] };
    const f = run(answer);
    f.call('setupQuizStats'); answer.code = 500; f.call('syncQuizStats');
    expect(f.line(4)[1]).toBe('二');
    answer.code = 200; answer.rows = []; f.call('syncQuizStats');
    expect(f.line(3)).toEqual([undefined, undefined, undefined, undefined]);
  });
});
