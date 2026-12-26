import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { describe, expect, it, vi } from 'vitest';

// The app draws edge to edge (Android 15+ with targetSdk 35+) and the account page has no tab bar to
// absorb the system navigation bar, so on 0.5.24 the version line at the bottom sat under the bar and
// showed only as 版本 0.5.24 (4. The route keeps its bottom edge in the safe area.
vi.mock('react-native', () => ({ ScrollView: 'ScrollView', Text: 'Text', View: 'View', StyleSheet: { create: (value: unknown) => value } }));
vi.mock('../../src/ui/quiz/useOwnQuizFacts', () => ({ useOwnQuizFacts: () => ({ group: '應許小組', points2026: 68 }) }));
vi.mock('../../src/ui/congregation/congregationStore', () => ({ useCongregation: () => ({ value: null }) }));
vi.mock('expo-router', () => ({ router: {}, Stack: { Screen: 'StackScreen' } }));
vi.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
vi.mock('../../src/ui/accountSurfaceComponent', () => ({ AccountSurface: 'AccountSurface' }));
vi.mock('../../src/ui/admin/AdminSection', () => ({ AdminSection: 'AdminSection' }));
// The route also hands in 「朗讀聽完就算讀完」 and 「我的小組」 (光佑 2026-12-13); each has its own storage and requests.
vi.mock('../../src/ui/ListenCompletionSetting', () => ({ ListenCompletionSetting: 'ListenCompletionSetting' }));
vi.mock('../../src/ui/listenCompletionStores', () => ({ LISTEN_COMPLETION_AVAILABLE: true }));
vi.mock('../../src/ui/quiz/AnswerReminderSetting', () => ({ AnswerReminderSetting: 'AnswerReminderSetting' }));
vi.mock('../../src/ui/SettingRows', () => ({ SettingGroup: 'SettingGroup', SettingRow: 'SettingRow' }));
vi.mock('../../src/ui/PageHeader', () => ({ PageHeader: 'PageHeader' }));
vi.mock('../../src/ui/thanks/ThanksSection', () => ({ ThanksSection: 'ThanksSection', useFallHere: () => ({ fall: () => undefined, petals: null }) }));
vi.mock('../../src/services/authSession', () => ({ useAuthSnapshot: () => ({ session: { memberId: 'me' } }) }));
import AccountScreen from '../../app/account';
import { theme } from '../../src/ui/Theme';

describe('account route', () => {
  it('keeps the page above the system navigation bar', async () => {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => { renderer = TestRenderer.create(React.createElement(AccountScreen)); });
    const area = renderer.root.find(node => String(node.type) === 'SafeAreaView');
    expect(area.props.edges).toContain('bottom');
    expect(area.props.style).toMatchObject({ flex: 1, backgroundColor: theme.colors.surface });
    expect(area.findAll(node => String(node.type) === 'AccountSurface')).toHaveLength(1);
    expect(area.findByType('ScrollView' as never).props.contentContainerStyle).toEqual({ flexGrow: 1 });
    expect(renderer.root.findByType('StackScreen' as never).props.options).toEqual({ headerShown: false });
    await act(async () => { renderer.unmount(); });
  });
});
