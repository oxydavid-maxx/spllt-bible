import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
const el = vi.hoisted(() => (name: string) => (props: { children?: unknown }) => require('react').createElement(name, props, props.children));
vi.mock('react-native', () => ({ Pressable: el('Pressable'), Text: el('Text'), View: el('View'), StyleSheet: { create: (styles: unknown) => styles }, Platform: { OS: 'android', select: (value: any) => value.android ?? value.default } }));
import { ThanksCard } from '../../src/ui/gamification/ThanksCard';

const film = { rewardId: 'film', name: '一起看電影', costPoints: 1, active: true, revision: 1 }, small = { rewardId: 'small', name: '精美小禮物', costPoints: 1, active: true, revision: 1 };
const old = { rewardId: 'ticket', name: '電影票', costPoints: 75, active: false, revision: 1 };
let member = 0, tree: TestRenderer.ReactTestRenderer | null = null;
afterEach(() => { act(() => tree?.unmount()); tree = null; });
const server = (target: unknown = null, list: unknown[] = [film, small]) => ({ getRewards: vi.fn(async () => list), getProfile: vi.fn(async () => ({ private: { redeemableBalance: 5, targetReward: target } })), setRewardTarget: vi.fn(async (_id: string | null) => undefined) });
async function draw(client: ReturnType<typeof server>, over: Record<string, unknown> = {}) {
  member += 1;
  await act(async () => { tree = TestRenderer.create(React.createElement(ThanksCard, { client: client as never, memberId: `m${member}`, today: '2027-01-10', points: 43, active: true, ...over })); });
  return tree!;
}
const labels = () => tree!.root.findAll((node) => (node.type as unknown) === 'Pressable').map((node) => node.props.accessibilityLabel);
const tap = async (index: number) => { await act(async () => { tree!.root.findAll((node) => (node.type as unknown) === 'Pressable')[index]!.props.onPress(); }); };

describe('謝謝你 2026 一起讀經', () => {
  it('offers both gifts to a member with 2026 points, and joining one leaves 改選 on the other', async () => {
    const client = server(old); await draw(client);
    expect(labels()).toEqual(['一起看電影，加入', '精美小禮物，加入']);
    await tap(0);
    expect(client.setRewardTarget).toHaveBeenCalledWith('film');
    expect(labels()).toEqual(['一起看電影，已加入', '精美小禮物，改選']);
    await tap(1);
    expect(client.setRewardTarget).toHaveBeenLastCalledWith('small');
    expect(labels()).toEqual(['一起看電影，改選', '精美小禮物，已加入']);
  });
  it('shows what was picked before', async () => { await draw(server(small)); expect(labels()).toEqual(['一起看電影，改選', '精美小禮物，已加入']); });
  it.each([['no 2026 points', { points: 0 }], ['points not known', { points: null }], ['1 February', { today: '2027-02-01' }]])('is not there with %s, and asks the server nothing', async (_why, over) => {
    const client = server(); await draw(client, over);
    expect(tree!.toJSON()).toBeNull(); expect(client.getRewards).not.toHaveBeenCalled();
  });
  it('is still there on 31 January', async () => { await draw(server(), { today: '2027-01-31' }); expect(labels()).toHaveLength(2); });
  it('waits until both gifts are on the sheet', async () => { await draw(server(null, [film])); expect(tree!.toJSON()).toBeNull(); });
  it('keeps a pick made while an older answer was still on its way', async () => {
    const client = server(film); await draw(client, { memberId: 'quick' }); act(() => tree!.unmount());
    let late!: (value: unknown) => void; client.getProfile.mockImplementationOnce(() => new Promise((done) => { late = done as never; }) as never);
    await draw(client, { memberId: 'quick' }); await tap(1);
    await act(async () => { late({ private: { redeemableBalance: 5, targetReward: film } }); });
    expect(labels()).toEqual(['一起看電影，改選', '精美小禮物，已加入']);
  });
  it('says so when a pick was not saved, and keeps the one before', async () => {
    const client = server(film); client.setRewardTarget.mockRejectedValueOnce(new Error('offline')); await draw(client);
    await tap(1);
    expect(labels()).toEqual(['一起看電影，已加入', '精美小禮物，改選']);
    expect(JSON.stringify(tree!.toJSON())).toContain('沒有存到');
  });
});
