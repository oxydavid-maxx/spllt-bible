import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';

// 光佑 2026-12-12: the tab bar has four tabs for a member with 答題, the three there always were for everyone
// else, and for a member without the invitation code only the reader, with one line asking for the code.
const state = vi.hoisted(() => ({
  access: { joinState: 'legacy', tabs: ['announcements', 'reader', 'progress'], quiz: false, previewUpdates: false, tester: false } as { joinState: string; tabs: string[]; quiz: boolean; previewUpdates: boolean; tester: boolean },
  waiting: false,
  status: 'ready',
}));
vi.mock('react-native', () => ({ Pressable: 'Pressable', Text: 'Text' }));
vi.mock('expo-router', () => {
  const runtime = require('react') as typeof React;
  const Screen = (props: Record<string, unknown>) => runtime.createElement('Screen', props);
  const Tabs = (props: Record<string, unknown>) => runtime.createElement('Tabs', props, props.children as React.ReactNode);
  Object.assign(Tabs, { Screen });
  return { Tabs, router: { replace: vi.fn() }, usePathname: () => '/reader' };
});
vi.mock('../../src/ui/quiz/accessStore', () => ({ useMemberAccess: () => ({ access: state.access, waiting: state.waiting, status: state.status }) }));
vi.mock('../../src/ui/quiz/InviteBar', () => ({
  InviteBar: (props: Record<string, unknown>) => require('react').createElement('InviteBar', props),
  AccessRetryBar: (props: Record<string, unknown>) => require('react').createElement('AccessRetryBar', props),
}));
vi.mock('@expo/vector-icons/MaterialCommunityIcons', () => ({ default: () => React.createElement('Icon') }));
vi.mock('../../src/ui/AccountEntryButton', () => ({ AccountEntryButton: () => React.createElement('AccountEntryButton') }));
vi.mock('../../src/ui/readingSession', () => ({ requestTodayReaderTabPress: vi.fn(), preserveReadingDateOnReturn: () => false }));
vi.mock('../../src/ui/readerImmersionState', () => ({ useReaderImmersionSnapshot: () => false }));
vi.mock('../../src/services/readerAudioBridge', () => ({ getReaderAudioSnapshot: () => ({ state: 'idle' }) }));
vi.mock('../../src/services/authSession', () => ({ useAuthSnapshot: () => ({ status: 'signed-in', session: { memberId: 'm', sessionToken: 't' }, epoch: 0 }) }));

import TabsLayout from '../../app/(tabs)/_layout';

let renderer: TestRenderer.ReactTestRenderer | null = null;
afterEach(() => { act(() => renderer?.unmount()); renderer = null; });
function render() {
  act(() => { renderer = TestRenderer.create(React.createElement(TabsLayout)); });
  const screens = renderer!.root.findAll((node) => String(node.type) === 'Screen');
  const options = (name: string) => screens.find((node) => node.props.name === name)!.props.options as Record<string, unknown>;
  return {
    visible: screens.filter((node) => node.props.options.href !== null).map((node) => node.props.name as string),
    options,
    tabs: renderer!.root.findByType('Tabs' as never).props as { screenOptions: Record<string, unknown> },
    inviteBars: renderer!.root.findAll((node) => String(node.type) === 'InviteBar').length,
    retryBars: renderer!.root.findAll((node) => String(node.type) === 'AccessRetryBar').length,
  };
}

describe('分頁列', () => {
  it('沒有答題的人：照舊三格，答題分頁藏起來', () => {
    state.access = { joinState: 'legacy', tabs: ['announcements', 'reader', 'progress'], quiz: false, previewUpdates: false, tester: false };
    const layout = render();
    expect(layout.visible).toEqual(['announcements', 'today', 'progress']);
    expect(layout.inviteBars).toBe(0);
    expect(layout.tabs.screenOptions.tabBarStyle).toBeUndefined();
  });

  it('有答題的人：公告、讀經、答題、積分四格', () => {
    state.access = { joinState: 'legacy', tabs: ['announcements', 'reader', 'quiz', 'progress'], quiz: true, previewUpdates: true, tester: true };
    state.waiting = false;
    const layout = render();
    expect(layout.visible).toEqual(['announcements', 'today', 'quiz', 'progress']);
    expect(layout.options('quiz')).toMatchObject({ title: '答題', tabBarAccessibilityLabel: '答題', tabBarBadge: undefined });
    expect(layout.inviteBars).toBe(0);
  });

  it('今天還沒答：答題圖示有小紅點', () => {
    state.access = { joinState: 'invited', tabs: ['announcements', 'reader', 'quiz', 'progress'], quiz: true, previewUpdates: false, tester: false };
    state.waiting = true;
    const quiz = render().options('quiz');
    expect(quiz).toMatchObject({ tabBarBadge: '', tabBarAccessibilityLabel: '答題，今天還沒答' });
    expect(quiz.tabBarBadgeStyle).toMatchObject({ height: 10, borderRadius: 5 });
  });

  it('沒填邀請碼：只有讀經，分頁列換成一行邀請碼', () => {
    state.access = { joinState: 'reading', tabs: ['reader'], quiz: false, previewUpdates: false, tester: false };
    state.waiting = false;
    const layout = render();
    expect(layout.visible).toEqual(['today']);
    expect(layout.tabs.screenOptions.tabBarStyle).toEqual({ display: 'none' });
    expect(layout.options('reader').tabBarStyle).toEqual({ display: 'none' });
    expect(layout.inviteBars).toBe(1);
  });

  it('剛登入、讀不到這個人看得到什麼：只有讀經和「再試一次」，不是三個都被拒絕的分頁', () => {
    state.access = { joinState: 'legacy', tabs: ['announcements', 'reader', 'progress'], quiz: false, previewUpdates: false, tester: false };
    state.status = 'unreadable';
    const layout = render();
    state.status = 'ready';
    expect(layout.visible).toEqual(['today']);
    expect(layout.tabs.screenOptions.tabBarStyle).toEqual({ display: 'none' });
    expect([layout.retryBars, layout.inviteBars]).toEqual([1, 0]);
  });
});
