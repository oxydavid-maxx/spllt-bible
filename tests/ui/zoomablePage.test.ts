import React, { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The gesture itself: bulletinBoard.test.ts replaces PanResponder, so a page that never zoomed on a phone passed there (2026-12-26). */
type Touch = { pageX: number; pageY: number };
type Config = Record<string, (event: unknown, gesture?: unknown) => unknown>;
const shared = vi.hoisted(() => ({ config: null as unknown, values: [] as Array<{ value: number }> }));
vi.mock('react-native', () => {
  const part = (name: string) => (props: Record<string, unknown>) => createElement(name, props, props.children as React.ReactNode);
  class Value { value: number; constructor(value: number) { this.value = value; shared.values.push(this); } setValue(next: number) { this.value = next; } }
  return { Animated: { Value, View: part('AnimatedView') }, Image: part('Image'), Pressable: part('Pressable'), Text: part('Text'), View: part('View'),
    PanResponder: { create: (config: unknown) => { shared.config = config; return { panHandlers: {} }; } }, StyleSheet: { create: (value: unknown) => value, absoluteFill: {} } };
});
vi.mock('../../src/ui/Theme', () => ({ theme: { control: {}, spacing: {}, radius: {}, type: { body: {} }, colors: {} } }));
vi.mock('../../src/ui/bulletin/BulletinPageStatus', () => ({ PAGE_FAILED: '', PAGE_LOADING: '', PageStatus: () => null, usePageLoad: () => ({ state: 'ready', attempt: 0, onLoad: () => undefined, onError: () => undefined, retry: () => undefined }) }));
import { ZoomablePage } from '../../src/ui/bulletin/ZoomablePage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const at = (...touches: Array<[number, number]>) => ({ nativeEvent: { touches: touches.map(([pageX, pageY]): Touch => ({ pageX, pageY })), pageX: touches[0]?.[0] ?? 0, pageY: touches[0]?.[1] ?? 0, locationX: touches[0]?.[0] ?? 0, locationY: touches[0]?.[1] ?? 0 } });
const still = { dx: 0, dy: 0 };
const zoom = vi.fn();
let on: Config;
const scale = () => shared.values[0]!.value;
beforeEach(() => {
  shared.values.length = 0; zoom.mockClear();
  act(() => { create(createElement(ZoomablePage, { source: { uri: 'x' }, page: { width: 400, height: 600 }, view: { width: 400, height: 800 }, label: '1', onZoomChange: zoom })); });
  on = shared.config as Config;
});
const lift = (x: number, y: number) => on.onPanResponderRelease!({ nativeEvent: { ...at([x, y]).nativeEvent, touches: [] } }, still);

describe('a 週刊 page on a phone', () => {
  it('takes the gesture at its first finger, or the Modal around it does and a second finger is never heard of', () => {
    expect(on.onStartShouldSetPanResponder!(at([200, 400]))).toBe(true);
    // The pager's own scrolling is left alone until the page is zoomed.
    expect(on.onShouldBlockNativeResponder!(at([200, 400]))).toBe(false);
  });
  it('zooms when the fingers land one after the other, as Android reports them', () => {
    on.onPanResponderGrant!(at([200, 380])); on.onPanResponderStart!(at([200, 380], [200, 420]));
    on.onPanResponderMove!(at([200, 340], [200, 460]));
    expect(scale()).toBe(3);
    expect(zoom).toHaveBeenLastCalledWith(true);
    on.onPanResponderRelease!(at(), still);
    expect([scale(), zoom.mock.calls.at(-1), on.onShouldBlockNativeResponder!(at([1, 1])), on.onPanResponderTerminationRequest!(at())]).toEqual([3, [true], true, false]);
  });
  it('gives the pager back when it takes a sideways finger', () => {
    on.onPanResponderGrant!(at([300, 400])); on.onPanResponderMove!(at([250, 400])); on.onPanResponderTerminate!(at());
    expect([scale(), zoom.mock.calls.at(-1)]).toEqual([1, [false]]);
  });
  it('two quick taps zoom in where they land, two more go back; one tap or two slow ones do nothing', () => {
    vi.useFakeTimers();
    try {
      const tap = (x: number, y: number) => { on.onPanResponderGrant!(at([x, y])); lift(x, y); };
      tap(100, 400); expect(scale()).toBe(1);
      vi.advanceTimersByTime(600); tap(100, 400); expect(scale()).toBe(1);
      vi.advanceTimersByTime(150); tap(104, 402); expect([scale(), zoom.mock.calls.at(-1)]).toEqual([2.5, [true]]);
      expect(shared.values[1]!.value).toBeGreaterThan(0); // the left side came to the middle
      vi.advanceTimersByTime(600); tap(100, 400); vi.advanceTimersByTime(150); tap(100, 400);
      expect([scale(), zoom.mock.calls.at(-1)]).toEqual([1, [false]]);
    } finally { vi.useRealTimers(); }
  });
});
