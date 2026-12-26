import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
const el = vi.hoisted(() => (name: string) => (props: { children?: unknown }) => require('react').createElement(name, props, props.children));
vi.mock('react-native', () => ({ Pressable: el('Pressable'), ScrollView: el('ScrollView'), Text: el('Text'), View: el('View'), Modal: el('Modal'), StyleSheet: { create: (styles: unknown) => styles }, Platform: { OS: 'android', select: (value: any) => value.android ?? value.default } }));
vi.mock('react-native-safe-area-context', () => ({ SafeAreaView: el('SafeAreaView'), SafeAreaProvider: el('SafeAreaProvider') }));
vi.mock('@expo/vector-icons/MaterialCommunityIcons', () => ({ default: el('Icon') }));
vi.mock('../../src/services/authSession', () => ({ useAuthSnapshot: () => ({ epoch: 1 }) }));
vi.mock('../../src/ui/PanelModal', () => ({ PanelModal: el('PanelModal') }));
vi.mock('../../src/ui/useAutoUpdateHold', () => ({ useAutoUpdateHold: () => undefined }));
import { WarmUpHost, WarmUpPage, playWarmUp } from '../../src/ui/quiz/WarmUpQuiz';
import { WARM_UP } from '../../src/ui/quiz/warmUpQuestions';

let tree: TestRenderer.ReactTestRenderer | null = null;
afterEach(() => { act(() => tree?.unmount()); tree = null; });
const words = () => JSON.stringify(tree!.toJSON());
const button = (label: string) => tree!.root.findAll((node) => (node.type as unknown) === 'Pressable' && (node.props.accessibilityLabel === label || node.findAll((inner) => (inner.type as unknown) === 'Text' && inner.props.children === label).length > 0))[0]!;
const tap = (label: string) => act(() => { button(label).props.onPress(); });

describe('先玩幾題', () => {
  it('has one right answer among different choices for every question', () => {
    for (const { choices, answer } of WARM_UP) { expect(choices[answer]).toBeTruthy(); expect(new Set(choices).size).toBe(choices.length); }
    expect(new Set(WARM_UP.map((question) => question.answer)).size).toBeGreaterThan(1); // not always the same place
  });
  it('says right or wrong at once, takes one answer each, and adds up only here', () => {
    const close = vi.fn(); act(() => { tree = TestRenderer.create(React.createElement(WarmUpPage, { onClose: close })); });
    expect(words()).toContain('不算分');
    WARM_UP.forEach((question, at) => {
      const choice = at === 0 ? question.choices.find((_, index) => index !== question.answer)! : question.choices[question.answer]!;
      tap(choice);
      expect(words()).toContain(at === 0 ? `是「${question.choices[question.answer]}」。` : '答對了！');
      tree!.root.findAll((node) => (node.type as unknown) === 'Pressable' && node.props.disabled === true).forEach((node) => act(() => node.props.onPress())); // a second tap counts nothing
      tap(at + 1 < WARM_UP.length ? '下一題' : '看結果');
    });
    expect(words()).toContain(`答對 ${WARM_UP.length - 1} 題`);
    tap('再玩一次'); expect(words()).toContain('第 1 題');
    tap('關閉'); expect(close).toHaveBeenCalledTimes(1);
  });
  it('opens over the app from anywhere and closes with back', () => {
    act(() => { tree = TestRenderer.create(React.createElement(WarmUpHost)); }); expect(tree!.toJSON()).toBeNull();
    act(() => playWarmUp()); expect(words()).toContain('先玩幾題');
    act(() => { tree!.root.findAll((node) => (node.type as unknown) === 'PanelModal')[0]!.props.onRequestClose(); }); expect(tree!.toJSON()).toBeNull();
  });
});
