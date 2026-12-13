import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// 答題表單頁的組名對應 (光佑 2026-12-13 審查): 選了不會馬上生效，按「確認對應」才一次送整份；已生效的不能再改；
// 對不上的組名和已存的對應跟著清單回來，離開頁面再回來還能看到、還能答。
const primitive = vi.hoisted(() => (name: string) => (props: { children?: unknown }) => require('react').createElement(name, props, props.children));
vi.mock('react-native', () => ({ Pressable: primitive('Pressable'), Text: primitive('Text'), View: primitive('View'), ScrollView: primitive('ScrollView'), TextInput: primitive('TextInput'), StyleSheet: { create: (value: unknown) => value } }));
vi.mock('expo-router', () => ({ router: { push: vi.fn() } }));
const holds = vi.hoisted(() => [] as Array<[boolean, string]>);
vi.mock('../../src/ui/useAutoUpdateHold', () => ({ useAutoUpdateHold: (active: boolean, reason: string) => { holds.push([active, reason]); } }));
const access = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('../../src/ui/quiz/accessStore', () => ({ useMemberAccess: () => access }));
vi.mock('../../src/domain/gamificationV1', () => ({ taipeiDate: () => '2026-12-08' }));

import type { QuizGroupMismatch } from '../../src/domain/quiz';
import { QuizApiError, type QuizFormDay } from '../../src/services/quizClient';
import { GROUP_RENAME_APPLIED_TEXT, QuizFormsPage, renameAnswers } from '../../src/ui/admin/QuizForms';

const textOf = (node: TestRenderer.ReactTestInstance | string): string => typeof node === 'string' ? node : node.children.map(textOf).join('');
const texts = (tree: TestRenderer.ReactTestRenderer) => tree.root.findAll((node) => String(node.type) === 'Text' && String(node.parent?.type) !== 'Text').map(textOf);
const button = (tree: TestRenderer.ReactTestRenderer, label: string) => tree.root.findAll((node) => String(node.type) === 'Pressable' && node.props.accessibilityLabel === label)[0];

const OPTIONS = ['應許之地', '平安之家', '尚未加入小組'];
const open = (name: string, renameTo: string | null = null): QuizGroupMismatch => ({ name, members: 5, renameTo, applied: false });
function days(mismatches: QuizGroupMismatch[]): QuizFormDay[] {
  return [
    { date: '2026-12-08', url: 'https://example.invalid/a', title: '今天', questionCount: 10, groupOptions: OPTIONS, groupMismatches: [] },
    { date: '2026-12-09', url: 'https://example.invalid/b', title: '明天', questionCount: 10, groupOptions: OPTIONS, groupMismatches: mismatches },
  ];
}
function client(first: QuizGroupMismatch[]) {
  const state = { mismatches: first };
  const sent: Array<{ date: string; renames: Array<{ from: string; to: string | null }> }> = [];
  const api = {
    state, sent, fail: null as Error | null,
    listForms: vi.fn(async () => days(state.mismatches)),
    setGroupRenames: vi.fn(async (date: string, renames: Array<{ from: string; to: string | null }>) => { if (api.fail) throw api.fail; sent.push({ date, renames }); }),
    setForm: vi.fn(async () => undefined), removeForm: vi.fn(async () => undefined),
  };
  return api;
}
async function page(api: ReturnType<typeof client>) {
  access.client = api;
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => { tree = TestRenderer.create(React.createElement(QuizFormsPage)); });
  return tree;
}
/** Opens one old name's list (the nth on the page) and picks a group. */
async function pick(tree: TestRenderer.ReactTestRenderer, index: number, group: string) {
  const fields = () => tree.root.findAll((node) => String(node.type) === 'Pressable' && String(node.props.accessibilityLabel).startsWith('我的小組，'));
  await act(async () => { fields()[index].props.onPress(); });
  await act(async () => { tree.root.findAll((node) => String(node.type) === 'Pressable' && node.props.accessibilityRole === 'radio' && node.props.accessibilityLabel === group)[0].props.onPress(); });
}
const CONFIRM = '確認 12/9 (三) 的組名對應';

beforeEach(() => { holds.length = 0; });

describe('答題表單頁：組名對應', () => {
  it('送出的是整份表單的對應：改過的用新選的，沒動的照已存的', () => {
    expect(renameAnswers([open('應許', '應許之地'), open('平安'), { name: '喜樂', members: 0, renameTo: '平安之家', applied: true }], { 平安: '平安之家' }))
      .toEqual([{ from: '應許', to: '應許之地' }, { from: '平安', to: '平安之家' }]);
    expect(renameAnswers([open('應許', '應許之地')], { 應許: null })).toEqual([{ from: '應許', to: null }]);
  });

  it('對不上的組名跟著清單回來 (不用剛貼完)；在下拉選了不會送出，按「確認對應」才一次送整份', async () => {
    const api = client([open('平安'), open('應許')]);
    const tree = await page(api);
    expect(texts(tree)).toContain('平安 (5 人) 新表單沒有這個名字');
    expect(texts(tree)).toContain('應許 (5 人) 新表單沒有這個名字');
    // Nothing chosen yet: nothing to confirm.
    expect(button(tree, CONFIRM).props.disabled).toBe(true);
    await pick(tree, 1, '應許之地');
    expect(api.setGroupRenames).not.toHaveBeenCalled();
    expect(texts(tree).join('｜')).toContain('要改成：應許之地');
    expect(texts(tree).join('｜')).toContain('按「確認對應」才會存');
    // A choice not confirmed yet is not reloaded away by a downloaded update.
    expect(holds.at(-1)).toEqual([true, '組名對應還沒確認']);
    await pick(tree, 0, '平安之家');
    expect(api.setGroupRenames).not.toHaveBeenCalled();
    expect(button(tree, CONFIRM).props.disabled).toBe(false);
    api.state.mismatches = [open('平安', '平安之家'), open('應許', '應許之地')];
    await act(async () => { button(tree, CONFIRM).props.onPress(); });
    expect(api.sent).toEqual([{ date: '2026-12-09', renames: [{ from: '平安', to: '平安之家' }, { from: '應許', to: '應許之地' }] }]);
    // Read again from the server: what is on screen is what was saved.
    expect(api.listForms).toHaveBeenCalledTimes(2);
    expect(texts(tree)).toContain('12/9 (三) 起改成：應許之地');
    expect(button(tree, CONFIRM).props.disabled).toBe(true);
  });

  it('離開再回來：已存的對應還在，還能改回「先不改」，一樣要按確認', async () => {
    const api = client([open('應許', '應許之地')]);
    const tree = await page(api);
    expect(texts(tree)).toContain('12/9 (三) 起改成：應許之地');
    await act(async () => { button(tree, '應許 先不改').props.onPress(); });
    expect(api.setGroupRenames).not.toHaveBeenCalled();
    expect(texts(tree).join('｜')).toContain('要改回先不改');
    await act(async () => { button(tree, CONFIRM).props.onPress(); });
    expect(api.sent).toEqual([{ date: '2026-12-09', renames: [{ from: '應許', to: null }] }]);
  });

  it('已生效的對應：寫「這個對應已經生效，不能再改」，沒有下拉；只有它時沒有確認鈕', async () => {
    const tree = await page(client([{ name: '應許', members: 0, renameTo: '應許之地', applied: true }]));
    expect(GROUP_RENAME_APPLIED_TEXT).toBe('這個對應已經生效，不能再改');
    expect(texts(tree)).toContain('應許 → 應許之地');
    expect(texts(tree)).toContain(GROUP_RENAME_APPLIED_TEXT);
    expect(tree.root.findAll((node) => String(node.type) === 'Pressable' && String(node.props.accessibilityLabel).startsWith('我的小組，'))).toHaveLength(0);
    expect(button(tree, CONFIRM)).toBeUndefined();
  });

  it('送出時後端回 409 GROUP_RENAME_APPLIED：畫面寫已經生效，並重讀清單', async () => {
    const api = client([open('應許')]);
    const tree = await page(api);
    await pick(tree, 0, '平安之家');
    api.fail = new QuizApiError('GROUP_RENAME_APPLIED', false, 409);
    api.state.mismatches = [{ name: '應許', members: 0, renameTo: '應許之地', applied: true }];
    await act(async () => { button(tree, CONFIRM).props.onPress(); });
    expect(texts(tree).filter((line) => line === GROUP_RENAME_APPLIED_TEXT).length).toBeGreaterThan(0);
    expect(tree.root.findAll((node) => String(node.type) === 'Text' && node.props.accessibilityRole === 'alert').map(textOf)).toContain(GROUP_RENAME_APPLIED_TEXT);
    expect(api.listForms).toHaveBeenCalledTimes(2);
    expect(texts(tree)).toContain('應許 → 應許之地');
  });

  it('其他失敗：選的留著，寫沒有存到', async () => {
    const api = client([open('應許')]);
    const tree = await page(api);
    await pick(tree, 0, '應許之地');
    api.fail = new Error('offline');
    await act(async () => { button(tree, CONFIRM).props.onPress(); });
    expect(texts(tree)).toContain('沒有存到，請再按一次。');
    expect(texts(tree).join('｜')).toContain('要改成：應許之地');
    expect(button(tree, CONFIRM).props.disabled).toBe(false);
  });
});
