import { describe, expect, it } from 'vitest';
import { CORRECTIONS, correctRoles, correctSessions } from '../../tools/announce/corrections';

const planned = [
  { label: '第一堂', kind: '信息', title: '大堂參加受洗典禮', owner: null },
  { label: '第二堂', kind: null, title: '吃喝玩樂躺平系列: 出遊或桌遊', owner: '同工' },
];
const first = { label: '第一堂', kind: '全體去大堂', title: '受洗典禮：第一堂在大堂', owner: '竹科靈糧堂 慈雲路65號' };

describe('what 光佑 said about one coming Sunday', () => {
  it('says where everyone goes on 12/27 and keeps the fields nobody corrected', () => {
    expect(correctSessions('2026-12-27', planned)).toEqual([first, { label: '第二堂', kind: null, title: '玩桌遊', owner: '同工' }]);
    expect(correctRoles('2026-12-27', [{ label: '講員', value: '某人' }, { label: '清潔', value: '全體' }]))
      .toEqual([{ label: '講員', value: '第一堂全體去大堂' }, { label: '清潔', value: '全體' }]);
  });

  it('still says it when the sheets have no row or an empty roster cell', () => {
    expect(correctSessions('2026-12-27', [planned[1]])[0]).toEqual(first);
    expect(correctSessions('2026-12-27', [])).toEqual([first, { label: '第二堂', kind: null, title: '玩桌遊', owner: null }]);
    expect(correctRoles('2026-12-27', [{ label: '清潔', value: '全體' }])).toEqual([{ label: '講員', value: '第一堂全體去大堂' }, { label: '清潔', value: '全體' }]);
  });

  it('leaves every other Sunday as the sheets say', () => {
    expect(correctSessions('2027-01-03', planned)).toEqual(planned);
    expect(correctRoles('2027-01-03', [{ label: '講員', value: '某人' }])).toEqual([{ label: '講員', value: '某人' }]);
  });

  it('is only ever written for a Sunday', () => {
    for (const date of Object.keys(CORRECTIONS)) expect(new Date(`${date}T00:00:00Z`).getUTCDay(), date).toBe(0);
  });
});
