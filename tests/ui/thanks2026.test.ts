import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const { el, kept, back } = vi.hoisted(() => ({ el: (name: string) => (props: { children?: unknown }) => require('react').createElement(name, props, props.children), kept: new Map<string, string>(), back: [] as Array<() => boolean> }));
vi.mock('react-native', () => { const value = class { interpolate() { return 0; } }; return { Pressable: el('Pressable'), Text: el('Text'), View: el('View'), Image: el('Image'), ScrollView: el('ScrollView'), StyleSheet: { create: (styles: unknown) => styles }, Platform: { OS: 'android', select: (choice: any) => choice.android ?? choice.default },
  Animated: { View: el('AnimatedView'), Value: value, timing: () => ({}), parallel: () => ({ start: () => undefined, stop: () => undefined }) }, Easing: { linear: 0 }, useWindowDimensions: () => ({ width: 390, height: 844 }),
  BackHandler: { addEventListener: (_event: string, run: () => boolean) => { back.push(run); return { remove: () => { back.splice(back.indexOf(run), 1); } }; } }, AccessibilityInfo: {} }; });
vi.mock('react-native-svg', () => ({ default: el('Svg'), Defs: el('Defs'), LinearGradient: el('LinearGradient'), Path: el('Path'), Stop: el('Stop') }));
vi.mock('expo-secure-store', () => ({ getItem: () => null, getItemAsync: async (key: string) => kept.get(key) ?? null, setItemAsync: async (key: string, value: string) => { kept.set(key, value); } }));
vi.mock('../../src/ui/brandIcon', () => ({ GOLD_ICON: 1 }));
vi.mock('../../src/services/authSession', () => ({ useAuthSnapshot: () => ({ status: 'signed-in', session: { memberId: 'x' } }) }));
vi.mock('../../src/ui/quiz/accessStore', () => ({ useAccessSnapshot: () => ({ access: {}, status: 'idle' }), useQuizClient: () => null }));
const icon = vi.hoisted(() => ({ can: false, gold: false, stuck: false }));
vi.mock('../../src/ui/thanks/appIcon', () => ({ iconCanChange: () => icon.can, iconIsGold: () => icon.gold, changeIcon: async (gold: boolean) => { if (!icon.stuck) icon.gold = gold; return icon.gold; } }));
import { closeThanks, tierOf } from '../../src/ui/thanks/thanks2026';
import { ThanksHost } from '../../src/ui/thanks/ThanksHost';
import { ThanksSection } from '../../src/ui/thanks/ThanksSection';
import { ThanksRing } from '../../src/ui/thanks/ThanksRing';
import { petalWay, PETAL_MS, ReaderPetals } from '../../src/ui/thanks/PetalFall';

let tree: TestRenderer.ReactTestRenderer | null = null;
const text = () => JSON.stringify(tree?.toJSON() ?? null), day = (date: string) => vi.setSystemTime(new Date(`${date}T12:00:00+08:00`));
const press = (label: string) => act(async () => { tree!.root.findAll((node) => (node.type as unknown) === 'Pressable' && node.props.accessibilityLabel === label)[0]!.props.onPress(); });
const client = (points2026: number | null) => ({ getPoints: vi.fn(async () => ({ points2026 }) as never) });
async function open(asks: ReturnType<typeof client>, memberId = 'me', focused = true) {
  await act(async () => { tree?.unmount(); closeThanks(); });
  await act(async () => { tree = TestRenderer.create(React.createElement(React.Fragment, null, React.createElement(ThanksHost, { client: asks, memberId }), React.createElement(ThanksSection, { memberId }), React.createElement(ReaderPetals, { memberId, focused }))); });
  await act(async () => { await new Promise((done) => { setTimeout(done, 15); }); });
}
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); kept.clear(); day('2026-12-28'); });
afterEach(async () => { await act(async () => { tree?.unmount(); closeThanks(); }); tree = null; vi.useRealTimers(); });

describe('謝謝你 2026, all of 2027', () => {
  it('is gold from 8 points and silver below, for nobody without points, until the year ends', () => {
    expect([70, 8, 7, 1, 0, null].map((points) => tierOf(points, '2027-06-01'))).toEqual(['gold', 'gold', 'silver', 'silver', null, null]);
    expect(tierOf(70, '2027-12-31')).toBe('gold'); expect(tierOf(70, '2028-01-01')).toBeNull();
  });
  it('says thank you once, in the member\'s own colour and days', async () => {
    await open(client(43)); expect(text()).toContain('你讀了 43 天'); expect(text()).toContain('你的名字有一圈金邊'); expect(back).toHaveLength(1);
    await press('開始讀經'); expect(text()).not.toContain('你的名字有'); expect(back).toHaveLength(0);
    await open(client(43)); expect(text()).not.toContain('你的名字有'); expect(text()).toContain('你讀了 43 天，這一年都有金邊');
    await open(client(3), 'other'); expect(text()).toContain('你的名字有一圈銀邊');
  });
  it('shows nothing to a member without 2026 points', async () => { await open(client(0)); expect(tree!.toJSON()).toBeNull(); });
  it('stops asking the server once December can no longer be made up, and still knows', async () => {
    await open(client(9)); day('2027-01-08'); const asks = client(9); await open(asks); expect(asks.getPoints).not.toHaveBeenCalled(); expect(text()).toContain('9 天');
    day('2027-01-07'); const early = client(10); await open(early); expect(early.getPoints).toHaveBeenCalledTimes(1); expect(text()).toContain('10 天');
  });
  it('飄花 is for the day it was pressed, on the reading page only while it is in front', async () => {
    const pieces = () => tree!.root.findAll((node) => (node.type as unknown) === 'AnimatedView').length;
    await open(client(5)); await press('開始讀經'); expect(pieces()).toBe(0);
    await press('飄一天'); expect(pieces()).toBe(16);
    await open(client(5), 'me', false); expect(pieces()).toBe(0);
    await open(client(5)); expect(pieces()).toBe(16);
    day('2026-12-29'); await open(client(5)); expect(pieces()).toBe(0); expect(text()).toContain('飄一天');
  });
  it('the gold picture goes on and comes off again, and there is no button where the installer has none', async () => {
    await open(client(3)); expect(text()).not.toContain('金色圖示');
    icon.can = true; await open(client(3)); await press('換成金色'); expect(icon.gold).toBe(true);
    await press('換回原本的'); expect(icon.gold).toBe(false);
    icon.stuck = true; await press('換成金色'); expect(text()).toContain('沒有換成'); expect(text()).toContain('換成金色');
  });
  it('every petal is gone within five seconds', () => { for (let i = 0; i < 200; i += 1) { const way = petalWay(i, 390, 844); expect(way.wait + way.life).toBeLessThanOrEqual(PETAL_MS); expect(way.seen[0]).toBe(0); expect(way.seen.at(-1)).toBeCloseTo(0); } });
  it('puts no ring on anybody else', () => { act(() => { tree = TestRenderer.create(React.createElement(ThanksRing, { tier: null, size: 34, children: 'A' })); }); expect(tree!.toJSON()).toBe('A'); });
});
