import React from 'react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import TestRenderer, { act } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';

// 維護者 2026-10-31:「在這個畫面裡面有兩個管理的地方，我覺得有一點不 consistent」→ A：「同意：我的帳戶管理入口照 A
// 收成一個管理者區塊」. The three administrator entries were a card marked 管理者 ›, a card whose note began
// 只給管理者：, and a faint 全體 (管理) › at the foot of the page. Now one heading over one card of three rows.
vi.hoisted(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
const state = vi.hoisted(() => ({ capabilities: null as null | { canViewAllScores: boolean; canUsePreviewUpdates?: boolean }, access: { quiz: false, tester: false } }));
const primitive = vi.hoisted(() => (name: string) => (props: { children?: unknown }) => require('react').createElement(name, props, props.children));
vi.mock('react-native', () => ({ StyleSheet: { create: (s: unknown) => s, hairlineWidth: 1 }, Text: primitive('Text'), View: primitive('View') }));
vi.mock('../../src/services/viewerCapabilities', () => ({ useViewerCapabilities: () => state.capabilities }));
vi.mock('../../src/ui/AdminAllScoresEntry', () => ({ AdminAllScoresEntry: primitive('AllScoresRow') }));
vi.mock('../../src/ui/admin/BackOffice', () => ({ BackOfficeEntry: primitive('BackOfficeRow') }));
const endPreview = vi.hoisted(() => vi.fn());
vi.mock('../../src/ui/admin/OtaUpdates', () => ({ AdminOtaUpdatesEntry: primitive('OtaRow'), useEndPreviewForNonAdministrator: endPreview }));
vi.mock('../../src/ui/admin/QuizForms', () => ({ QuizFormsEntry: primitive('QuizFormsRow'), ReplayJoinEntry: primitive('ReplayJoinRow') }));
vi.mock('../../src/ui/quiz/accessStore', () => ({ useAccessSnapshot: () => ({ access: state.access }) }));
import { AdminSection } from '../../src/ui/admin/AdminSection';

let tree: TestRenderer.ReactTestRenderer | null = null;
afterEach(() => { act(() => tree?.unmount()); tree = null; state.capabilities = null; state.access = { quiz: false, tester: false }; });
const render = async () => { await act(async () => { tree = TestRenderer.create(React.createElement(AdminSection)); }); };

describe('the 管理者 card on 我的帳戶', () => {
  it('shows nothing to a member, or while the role is still unknown', async () => {
    await render();
    expect(tree!.toJSON()).toBeNull();
    act(() => tree!.unmount());
    state.capabilities = { canViewAllScores: false };
    await render();
    expect(tree!.toJSON()).toBeNull();
    // Drawing nothing still hands the definite 'not an administrator' to the preview switch, which leaves preview.
    expect(endPreview).toHaveBeenLastCalledWith({ canViewAllScores: false });
  });

  it('says 管理者 once and lists 全體, 後台規則與文件 and 先收到測試版更新 in one card, in that order', async () => {
    state.capabilities = { canViewAllScores: true };
    await render();
    const headings = tree!.root.findAll((node) => String(node.type) === 'Text' && node.props.accessibilityRole === 'header');
    expect(headings.map((node) => node.props.children)).toEqual(['管理者 · 只有你看得到']);
    const rows = tree!.root.findAll((node) => ['AllScoresRow', 'BackOfficeRow', 'OtaRow'].includes(String(node.type)));
    expect(rows.map((node) => String(node.type))).toEqual(['AllScoresRow', 'BackOfficeRow', 'OtaRow']);
    // The rows sit together in one card under the heading: the smallest View holding all three holds no heading.
    const holds = (view: TestRenderer.ReactTestInstance, type: string) => view.findAll((node) => String(node.type) === type).length > 0;
    const cards = tree!.root.findAll((node) => String(node.type) === 'View' && ['AllScoresRow', 'BackOfficeRow', 'OtaRow'].every((type) => holds(node, type)));
    const card = cards[cards.length - 1];
    expect(card.findAll((node) => node.props.accessibilityRole === 'header')).toHaveLength(0);
  });
});

// 光佑 2026-12-12: the testers' list sees 先收到測試版更新, never 全體 or 後台.
describe('the 測試者 card on 我的帳戶', () => {
  const rowTypes = ['AllScoresRow', 'BackOfficeRow', 'QuizFormsRow', 'OtaRow', 'ReplayJoinRow'];
  const rows = () => tree!.root.findAll((node) => rowTypes.includes(String(node.type))).map((node) => String(node.type));
  const headings = () => tree!.root.findAll((node) => String(node.type) === 'Text' && node.props.accessibilityRole === 'header').map((node) => node.props.children);

  it('gives a tester the preview switch and the 加入 replay, and no administrator row', async () => {
    state.capabilities = { canViewAllScores: false, canUsePreviewUpdates: true };
    state.access = { quiz: true, tester: true };
    await render();
    expect(headings()).toEqual(['測試者 · 只有你看得到']);
    expect(rows()).toEqual(['OtaRow', 'ReplayJoinRow']);
  });

  it('gives an administrator who is also a tester 答題表單 and the replay, after the rows they always had', async () => {
    state.capabilities = { canViewAllScores: true };
    state.access = { quiz: true, tester: true };
    await render();
    expect(headings()).toEqual(['管理者 · 只有你看得到']);
    expect(rows()).toEqual(['AllScoresRow', 'BackOfficeRow', 'QuizFormsRow', 'OtaRow', 'ReplayJoinRow']);
  });
});

describe('no administrator row labels itself again', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
  it('drops 管理者 ›, 只給管理者： and 全體 (管理) › from the account page rows', () => {
    const text = ['src/ui/AdminAllScoresEntry.tsx', ...files('src/ui/admin')].map((path) => readFileSync(path, 'utf8')).join('\n');
    expect(text).not.toMatch(/>管理者 ›</);
    expect(text).not.toMatch(/>只給管理者：/);
    expect(text).not.toMatch(/>全體 \(管理\) ›</);
  });
});
