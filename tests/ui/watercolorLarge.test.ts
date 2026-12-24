import { createElement, forwardRef, useImperativeHandle } from 'react';
import { act, create } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';

const slid = vi.hoisted(() => vi.fn());
vi.mock('react-native', () => ({ Image: 'Image', Modal: 'Modal', Pressable: 'Pressable', Text: 'Text', View: 'View', StyleSheet: { create: (value: unknown) => value }, useWindowDimensions: () => ({ width: 400, height: 900 }),
  ScrollView: forwardRef((props: object, ref) => { useImperativeHandle(ref, () => ({ scrollTo: slid })); return createElement('ScrollView', props); }) }));
vi.mock('react-native-svg', () => ({ default: 'Svg', G: 'G', Path: 'Path', Rect: 'Rect', Text: 'SvgText' }));
vi.mock('react-native-safe-area-context', () => ({ SafeAreaProvider: 'SafeAreaProvider', SafeAreaView: 'SafeAreaView' }));
vi.mock('../../src/ui/useAutoUpdateHold', () => ({ useAutoUpdateHold: () => undefined }));
vi.mock('../../src/ui/watercolor/backgrounds', () => ({ backgroundFor: () => 1 }));
import { BranchArt } from '../../src/ui/watercolor/Watercolor';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
it('opens the picture large when it is tapped, from its middle, and closes with the button or the phone’s back', () => {
  let tree!: ReturnType<typeof create>;
  act(() => { tree = create(createElement(BranchArt, { daysRead: 5, scores: [1] })); });
  const type = (name: string) => tree.root.findAll((node) => (node.type as unknown) === name);
  const tap = (label: RegExp) => act(() => { type('Pressable').find((node) => label.test(node.props.accessibilityLabel))!.props.onPress(); });
  expect([type('Modal').length, type('Text').length]).toEqual([0, 0]);
  tap(/^我的枝子/);
  act(() => { type('ScrollView')[0].props.onContentSizeChange(); });
  expect([type('Modal').length, slid.mock.calls[0][0].x > 100]).toEqual([1, true]);
  expect(type('Text').map((node) => node.props.children)).toEqual(expect.arrayContaining(['讀一天，一片葉子。', '答一天，一顆果子，分數越高越大。']));
  tap(/^關閉$/);
  expect(type('Modal')).toHaveLength(0);
  tap(/^我的枝子/); act(() => { type('Modal')[0].props.onRequestClose(); });
  expect(type('Modal')).toHaveLength(0);
});
