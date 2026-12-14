import type { Congregation } from '../../services/devotionClient';

/**
 * The words for 青年/主堂 (維護者 2026-10-20, mock v3). Every sentence about where a member meets says "我" and
 * names both the side they are on and the side they are not, so an older member cannot read past it:
 * 「我在主堂聚會 (不是青年)」. One place, so the first choice, the 積分 page and 我的帳戶 never drift apart.
 */
// 青年堂 (光佑 2026-12-14「把青年改成青年堂。e.g., 我在青年堂聚會」): one name, here, for every screen.
export const SIDE_NAME: Record<Congregation, string> = { youth: '青年堂', main: '主堂' };
/**
 * Left to right wherever 主堂 and 青年 sit side by side (維護者 2026-10-31:「公告首頁大堂在左邊、青年在右邊，這樣才會跟
 * 積分那邊看分數一致」). Every switch takes its order from here; tests/tools/sideOrder.test.ts stops a screen from
 * ordering the two itself. CHOICES below is the first-run question, a list read top to bottom, not a switch.
 */
export const SIDE_ORDER: readonly Congregation[] = ['main', 'youth'];
/** The group card counts 主堂 as the whole church (青年 included), so it is named 全教會 there. */
export const GROUP_NAME: Record<Congregation, string> = { youth: SIDE_NAME.youth, main: '全教會' };

export const CHOICES: ReadonlyArray<{ value: Congregation; name: string; detail: string }> = [
  // 青年牧區 (光佑 2026-12-13): the 牧區's full name only here, where a member chooses; everywhere else 青年堂 (2026-12-14).
  { value: 'youth', name: SIDE_NAME.youth, detail: '青年牧區：國中、高中、大專' },
  { value: 'main', name: '主堂', detail: '社青、家長、長輩' },
];

export function otherSide(side: Congregation): Congregation {
  return side === 'youth' ? 'main' : 'youth';
}

/** 「我在主堂聚會」 and the quieter 「(不是青年)」, kept apart so a screen can set the second one lighter. */
export function whereParts(side: Congregation): { says: string; not: string } {
  return { says: `我在${SIDE_NAME[side]}聚會`, not: `(不是${SIDE_NAME[otherSide(side)]})` };
}

/** 「我在主堂聚會 (不是青年)」 */
export function whereSentence(side: Congregation): string {
  const parts = whereParts(side);
  return `${parts.says} ${parts.not}`;
}

export const QUESTION = '我平常在哪裡聚會？';
