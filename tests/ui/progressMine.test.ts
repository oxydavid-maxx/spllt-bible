import React, { createElement, useEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';

/** 積分 for a member with 答題 (光佑 2026-12-24): one screen and one question to the server; the old page's reads are not made. */
const state = vi.hoisted(() => ({ quiz: true, focus: [] as Array<() => void | (() => void)>, fetches: vi.fn() }));
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn() }));
vi.mock('expo-router', () => ({ router: { navigate: vi.fn() }, useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]) }));
vi.mock('../../src/ui/quiz/accessStore', () => ({ useAccessSnapshot: () => ({ access: { quiz: state.quiz } }), useQuizClient: () => ({ getPoints: vi.fn() }) }));
vi.mock('../../src/ui/gamification/PointsBoard', () => ({ PointsBoard: (props: object) => createElement('PointsBoard', props) }));
vi.mock('../../src/services/gamificationApiClient', async (load) => ({ ...await load<object>(), createGamificationApiClient: () => new Proxy({}, { get: (_target, name) => (...args: unknown[]) => { state.fetches(name, args); return new Promise(() => undefined); } }) }));
import ProgressScreen from '../../app/(tabs)/progress';
import { requestOpenFriendsList } from '../../src/services/friendPush';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let tree: ReactTestRenderer | null = null;
afterEach(() => { act(() => tree?.unmount()); tree = null; state.fetches.mockClear(); });
const board = () => tree!.root.findAll((node) => String(node.type) === 'PointsBoard');

it('draws the one screen and makes none of the old page’s requests', async () => {
  await act(async () => { tree = create(createElement(ProgressScreen)); });
  expect(board()).toHaveLength(1);
  expect(state.fetches).not.toHaveBeenCalled();
});
it('opens the list for 好友, and for a request left on the way here', async () => {
  await act(async () => { tree = create(createElement(ProgressScreen)); });
  await act(async () => { board()[0].props.onFriends(); });
  expect(board()).toHaveLength(0);
  act(() => tree?.unmount());
  requestOpenFriendsList();
  await act(async () => { tree = create(createElement(ProgressScreen)); });
  expect(board()).toHaveLength(0);
});
