import React, { createElement, useEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';

/** 積分 for a member with 答題 (光佑 2026-12-24): one screen and one question to the server; the old page's reads are not made. */
const state = vi.hoisted(() => ({ quiz: true, focus: [] as Array<() => void | (() => void)>, fetches: vi.fn(), client: { getPoints: vi.fn(), getFriends: vi.fn(async () => []) } }));
vi.mock('react-native', () => {
  const primitive = (name: string) => (props: { children?: unknown }) => require('react').createElement(name, props, props.children);
  return { BackHandler: { addEventListener: () => ({ remove() {} }) }, AppState: { currentState: 'active', addEventListener: vi.fn(() => ({ remove: vi.fn() })) }, Pressable: primitive('Pressable'), Text: primitive('Text'), TextInput: primitive('TextInput'), View: primitive('View'), StyleSheet: { create: (value: unknown) => value } };
});
vi.mock('react-native-safe-area-context', () => ({ SafeAreaProvider: (props: any) => props.children, SafeAreaView: (props: any) => props.children }));
vi.mock('../../src/services/useCompletionController', () => ({ useCompletionController: (options: { planId: string; taskDate: string }) => ({ record: { memberId: 'self', planId: options.planId, taskDate: options.taskDate, status: 'UNREPORTED', revision: 0, syncStatus: 'CONFIRMED' }, pending: false, syncError: false, retryable: false, complete: vi.fn(async () => undefined), requestUndo: vi.fn() }) }));
vi.mock('../../src/ui/CompletionAwardFeedback', () => ({ CompletionAwardFeedback: () => null }));
vi.mock('../../src/storage/mobileDatabase', () => ({ openQingmuRepository: vi.fn(), openQingmuReaderPositionStore: vi.fn() }));
vi.mock('../../src/services/apiClient', () => ({ createApiClient: () => ({ getReadingDays: async () => undefined }) }));
vi.mock('react-native-svg', () => { const el = (name: string) => (props: { children?: unknown }) => require('react').createElement(name, props, props.children); return { default: el('Svg'), Circle: el('Circle'), Polyline: el('Polyline'), Path: el('Path'), Rect: el('Rect'), G: el('G'), Line: el('Line'), Text: el('SvgText') }; });
vi.mock('../../src/services/adminUnlockGuard', () => ({ createNativeAdminAuthenticator: () => null, createAdminUnlockGuard: () => ({ state: 'locked', clear() { this.state = 'locked'; }, async unlock() { this.state = 'unlocked'; return true; } }) }));
vi.mock('../../src/ui/gamification/ScoreProfile', () => ({ ScoreProfile: (props: any) => require('react').createElement('ScoreProfile', props) }));
vi.mock('../../src/ui/gamification/PeopleList', () => ({ PeopleList: (props: any) => require('react').createElement('PeopleList', props) }));
vi.mock('../../src/ui/gamification/ActionSheet', () => ({ ActionSheet: () => null }));
vi.mock('../../src/ui/gamification/FriendQrPanel', () => ({ FriendQrPanel: () => null }));
vi.mock('../../src/ui/gamification/RedemptionList', () => ({ RedemptionList: () => null }));
vi.mock('../../src/ui/gamification/RewardControls', () => ({ RewardControls: () => null }));
vi.mock('expo-local-authentication', () => ({ authenticateAsync: vi.fn(async () => ({ success: true })) }));
vi.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => undefined, deleteItemAsync: async () => undefined }));
vi.mock('../../src/services/authSession', () => { const auth = { status: 'signed-in', session: { memberId: 'self', sessionToken: 'token' }, profile: null, profileStatus: 'ready', epoch: 1 }; return { getAuthSnapshot: () => auth, isCurrentAuthSession: () => true, registerAuthLifecycleListener: () => () => undefined, useAuthSnapshot: () => auth }; });
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn() }));
vi.mock('expo-router', () => ({ router: { navigate: vi.fn() }, useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]) }));
vi.mock('../../src/ui/quiz/accessStore', () => ({ useAccessSnapshot: () => ({ access: { joinState: 'legacy', tabs: ['announcements', 'reader', 'progress'], quiz: state.quiz } }), useQuizClient: () => state.client }));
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
  await act(async () => { requestOpenFriendsList(); });
  expect(board()).toHaveLength(0);
  act(() => tree?.unmount());
  requestOpenFriendsList();
  await act(async () => { tree = create(createElement(ProgressScreen)); });
  expect(board()).toHaveLength(0);
});
