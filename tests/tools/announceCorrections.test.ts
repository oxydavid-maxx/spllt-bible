import { describe, expect, it } from 'vitest';
import { addWebDeck, CORRECTIONS, correctRoles, correctSessions, WEB_DECKS } from '../../tools/announce/corrections';

const planned = [
  { label: '第一堂', kind: '信息', title: '大堂參加受洗典禮', owner: null },
  { label: '第二堂', kind: null, title: '吃喝玩樂躺平系列: 出遊或桌遊', owner: '同工' },
];
const first = { label: '第一堂', kind: '全體去大堂', title: '大堂參加受洗典禮', owner: '竹科靈糧堂 慈雲路65號' };

describe('what 光佑 said about one coming Sunday', () => {
  it('says where everyone goes on 12/27 and keeps the fields nobody corrected', () => {
    expect(correctSessions('2026-12-27', planned)).toEqual([first, planned[1]]);
    expect(correctRoles('2026-12-27', [{ label: '講員', value: '某人' }, { label: '清潔', value: '全體' }]))
      .toEqual([{ label: '講員', value: '主日學全體去大堂' }, { label: '清潔', value: '全體' }]);
  });

  it('still says it when the sheets have no row or an empty roster cell', () => {
    expect(correctSessions('2026-12-27', [planned[1]])[0]).toEqual(first);
    expect(correctSessions('2026-12-27', [])).toEqual([first]);
    expect(correctRoles('2026-12-27', [{ label: '清潔', value: '全體' }])).toEqual([{ label: '講員', value: '主日學全體去大堂' }, { label: '清潔', value: '全體' }]);
  });

  it('leaves every other Sunday as the sheets say', () => {
    expect(correctSessions('2027-01-03', planned)).toEqual(planned);
    expect(correctRoles('2027-01-03', [{ label: '講員', value: '某人' }])).toEqual([{ label: '講員', value: '某人' }]);
  });

  it('is only ever written for a Sunday', () => {
    for (const date of [...Object.keys(CORRECTIONS), ...Object.keys(WEB_DECKS)]) expect(new Date(`${date}T00:00:00Z`).getUTCDay(), date).toBe(0);
  });
});

describe('a web deck the maintainer put on the board', () => {
  const session = (label: string) => ({ label, title: null, speaker: null, passage: null, audio: null, slides: 'report', sermonSlides: null, transcript: null, youtube: null });
  const lines: string[] = [];
  const log = (line: string) => { lines.push(line); };
  const decks = { '2026-12-20': { session: '第二堂' as const, name: '短講', url: 'https://example.invalid/watch/' } };

  it('goes to the named session only, in both the fields and the file list', () => {
    const plain = addWebDeck('2026-12-20', log, [session('第一堂'), session('第二堂')], decks);
    expect(plain.map((item) => item.sermonSlides)).toEqual([null, 'https://example.invalid/watch/']);
    expect(plain[1].slides).toBe('report');
    const listed = addWebDeck('2026-12-20', log, [{ ...session('第二堂'), materials: [{ name: 'a', role: 'slides', url: 'report' }] }], decks);
    expect(listed[0].materials).toEqual([{ name: 'a', role: 'slides', url: 'report' }, { name: '短講', role: 'sermonSlides', url: 'https://example.invalid/watch/' }]);
  });

  it('leaves other weeks and missing sessions alone', () => {
    const only = [session('第一堂')];
    expect(addWebDeck('2026-12-13', log, only, decks)).toBe(only);
    expect(lines).toEqual([]);
    expect(addWebDeck('2026-12-20', log, only, decks)).toBe(only);
    expect(lines).toEqual(['WEB DECK NOT PLACED 2026-12-20: no 第二堂']);
  });

  it('never links the presenter site, whose pages the remote controls', () => {
    for (const deck of Object.values(WEB_DECKS)) expect(new URL(deck.url).hostname).not.toMatch(/^ppt\./);
  });
});
