import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const phone = vi.hoisted(() => ({ night: true, os: 'android', dress: vi.fn() }));
vi.mock('react-native', () => ({ Modal: 'Modal', Platform: { get OS() { return phone.os; } } }));
vi.mock('../../src/ui/look', () => ({ get STARTED_NIGHT() { return phone.night; }, dressPhoneAgain: phone.dress }));
const open = async (props: object) => { vi.resetModules(); const { PanelModal } = await import('../../src/ui/PanelModal'); let tree!: TestRenderer.ReactTestRenderer; act(() => { tree = TestRenderer.create(React.createElement(PanelModal, props)); }); return tree; };
const shown = (tree: TestRenderer.ReactTestRenderer) => tree.root.findByType('Modal' as never).props;
afterEach(() => { vi.useRealTimers(); phone.dress.mockReset(); Object.assign(phone, { night: true, os: 'android' }); });

it('by night on Android dresses the phone first, then opens under the bar', async () => {
  vi.useFakeTimers();
  const tree = await open({ transparent: true });
  expect([shown(tree).visible, phone.dress.mock.calls.length]).toEqual([false, 1]);
  act(() => { vi.advanceTimersByTime(60); });
  expect(shown(tree)).toMatchObject({ visible: true, transparent: true, statusBarTranslucent: true, navigationBarTranslucent: true });
});
it('does nothing of its own by day, on an iPhone, or while the panel is closed', async () => {
  phone.night = false;
  expect(shown(await open({ visible: true }))).toEqual({ visible: true });
  Object.assign(phone, { night: true, os: 'ios' });
  expect(shown(await open({ visible: true }))).toEqual({ visible: true });
  phone.os = 'android';
  expect(shown(await open({ visible: false })).visible).toBe(false);
  expect(phone.dress).not.toHaveBeenCalled();
});
