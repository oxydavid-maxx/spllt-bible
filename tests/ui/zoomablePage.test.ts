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
import { pageAfterDrag } from '../../src/ui/bulletin/zoomMath';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const at = (...touches: Array<[number, number]>) => ({ nativeEvent: { touches: touches.map(([pageX, pageY]): Touch => ({ pageX, pageY })), pageX: touches[0]?.[0] ?? 0, pageY: touches[0]?.[1] ?? 0, locationX: touches[0]?.[0] ?? 0, locationY: touches[0]?.[1] ?? 0 } });
const still = { dx: 0, dy: 0 };
const touched = vi.fn(), drag = vi.fn(), dragEnd = vi.fn();
let on: Config;
const scale = () => shared.values[0]!.value;
beforeEach(() => {
  shared.values.length = 0; vi.clearAllMocks();
  act(() => { create(createElement(ZoomablePage, { source: { uri: 'x' }, page: { width: 400, height: 600 }, view: { width: 400, height: 800 }, label: '1', onTouched: touched, onDrag: drag, onDragEnd: dragEnd })); });
  on = shared.config as Config;
});
const lift = (x: number, y: number) => on.onPanResponderRelease!({ nativeEvent: { ...at([x, y]).nativeEvent, touches: [] } }, still);

describe('a 週刊 page on a phone', () => {
  it('takes the gesture at its first finger and gives it to nobody, or the Modal or the scroller around it does', () => {
    expect([on.onStartShouldSetPanResponder!(at([200, 400])), on.onPanResponderTerminationRequest!(at())]).toEqual([true, false]);
    // Unset means React Native keeps the native scroller out for the whole gesture.
    expect(on.onShouldBlockNativeResponder).toBeUndefined();
  });
  it('zooms when the fingers land one after the other, as Android reports them', () => {
    on.onPanResponderGrant!(at([200, 380])); on.onPanResponderStart!(at([200, 380], [200, 420]));
    on.onPanResponderMove!(at([200, 340], [200, 460]), still);
    expect([scale(), touched.mock.calls.length, drag.mock.calls.length]).toEqual([3, 1, 0]);
    on.onPanResponderRelease!(at(), still);
    expect([scale(), dragEnd.mock.calls.length]).toEqual([3, 0]);
  });
  it('one finger drags the row; a second finger lets it go back and zooms', () => {
    on.onPanResponderGrant!(at([300, 400])); on.onPanResponderMove!(at([297, 400]), { dx: -3, dy: 0 });
    expect(drag).not.toHaveBeenCalled();
    on.onPanResponderMove!(at([200, 400]), { dx: -100, dy: 0 }); on.onPanResponderRelease!(at(), { dx: -100, dy: 0, vx: -0.6 });
    expect([drag.mock.calls, dragEnd.mock.calls]).toEqual([[[-100]], [[-100, -0.6]]]);
    on.onPanResponderGrant!(at([300, 400])); on.onPanResponderMove!(at([280, 400]), { dx: -20, dy: 0 });
    on.onPanResponderStart!(at([280, 400], [280, 440])); on.onPanResponderMove!(at([280, 380], [280, 460]), { dx: -20, dy: 0 });
    expect([dragEnd.mock.calls.at(-1), scale()]).toEqual([[0, 0], 2]);
    // Zoomed, one finger moves the page and not the row.
    on.onPanResponderRelease!(at(), still); drag.mockClear();
    on.onPanResponderGrant!(at([200, 400])); on.onPanResponderMove!(at([260, 400]), { dx: 60, dy: 0 });
    expect([drag.mock.calls.length, shared.values[1]!.value > 0]).toEqual([0, true]);
  });
  it('two quick taps zoom in where they land, two more go back; one tap or two slow ones do nothing', () => {
    vi.useFakeTimers();
    try {
      const tap = (x: number, y: number) => { on.onPanResponderGrant!(at([x, y])); lift(x, y); };
      tap(100, 400); expect(scale()).toBe(1);
      vi.advanceTimersByTime(600); tap(100, 400); expect(scale()).toBe(1);
      vi.advanceTimersByTime(150); tap(104, 402); expect(scale()).toBe(2.5);
      expect(shared.values[1]!.value).toBeGreaterThan(0); // the left side came to the middle
      vi.advanceTimersByTime(600); tap(100, 400); vi.advanceTimersByTime(150); tap(100, 400);
      expect(scale()).toBe(1);
    } finally { vi.useRealTimers(); }
  });
  it('rests on the next page after a fifth of the width or a flick, never past the ends', () => {
    expect([pageAfterDrag(0, 3, -90, 0, 400), pageAfterDrag(0, 3, -60, 0, 400), pageAfterDrag(0, 3, -30, -0.5, 400), pageAfterDrag(2, 3, -200, 0, 400), pageAfterDrag(1, 3, 90, 0, 400), pageAfterDrag(0, 3, 200, 1, 400)]).toEqual([1, 0, 1, 2, 0, 0]);
  });
});
