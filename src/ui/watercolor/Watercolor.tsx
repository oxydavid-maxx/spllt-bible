import { memo, useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { backgroundFor } from './backgrounds';
import { kindAt } from './treeKinds';
import { branchPicture, forestTrees, treePicture, type Stroke } from './watercolorModel';

const Strokes = ({ strokes }: { strokes: Stroke[] }) => <>{strokes.map((stroke, index) => <Path key={index} d={stroke.d} fill={stroke.fill} fillOpacity={stroke.opacity} />)}</>;
/** One small picture behind, one drawing over it. Still: nothing moves, so nothing is drawn again until a number changes. */
function Frame({ kind, height, label, children }: { kind: 'branch' | 'tree' | 'forest'; height: number; label: string; children: React.ReactNode }) {
  return <View accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.frame, { aspectRatio: 336 / height }]}>
    <Image source={backgroundFor(kind)} fadeDuration={0} resizeMode="cover" style={styles.sky} />
    <View style={styles.sky}><Svg width="100%" height="100%" viewBox={`0 0 336 ${height}`}>{children}</Svg></View>
  </View>;
}
/** The name on what is the viewer's own: their bough in the group's tree, the group's tree in 全教會. */
function Tag({ x, y, label }: { x: number; y: number; label: string }) {
  const wide = label.length * 12 + 14;
  return <G transform={`translate(${x} ${y})`}><Rect x={-wide / 2} y={-9} width={wide} height={18} rx={9} fill="#2B2926" /><SvgText textAnchor="middle" y={4.5} fontSize={12} fontWeight="700" fill="#FFFFFF">{label}</SvgText></G>;
}
const same = (left: readonly number[], right: readonly number[]) => left.length === right.length && left.every((value, index) => value === right[index]);

export const BranchArt = memo(function BranchArt({ daysRead, scores, kind }: { daysRead: number; scores: readonly number[]; kind?: number }) {
  const picture = useMemo(() => branchPicture(daysRead, scores, kind), [daysRead, scores, kind]);
  return <Frame kind="branch" height={214} label={`我的枝子 (${kindAt(kind).name})：${daysRead} 片葉子，${scores.length} 顆果子`}><Strokes strokes={picture.strokes} /></Frame>;
}, (left, right) => left.daysRead === right.daysRead && left.kind === right.kind && same(left.scores, right.scores));

export const TreeArt = memo(function TreeArt({ name, points, daysRead, myDays, scores, kind }: { name: string; points: number; daysRead: number; myDays: number; scores: readonly number[]; kind?: number }) {
  const tree = useMemo(() => treePicture(points, daysRead, scores, myDays, kind), [points, daysRead, scores, myDays, kind]);
  return <Frame kind="tree" height={214} label={`${name}的樹 (${kindAt(kind).name})：${points} 分，金色那一枝是我`}><G transform={`translate(${tree.x} ${tree.y}) scale(${tree.scale})`}><Strokes strokes={tree.picture.strokes} /></G>
    <Tag x={tree.x + tree.tip[0] * tree.scale + 16} y={Math.max(12, tree.y + tree.tip[1] * tree.scale - 12)} label="我" /></Frame>;
}, (left, right) => left.name === right.name && left.points === right.points && left.daysRead === right.daysRead && left.myDays === right.myDays && left.kind === right.kind && same(left.scores, right.scores));

export const ForestArt = memo(function ForestArt({ points, mine, kinds, name }: { points: readonly number[]; mine: number | null; kinds: readonly number[]; name: string | null }) {
  const trees = useMemo(() => forestTrees(points, mine, kinds), [points, mine, kinds]);
  const own = trees.find((tree) => tree.mine), label = name?.replace(/小組$/, '') ?? '';
  return <Frame kind="forest" height={250} label={`全教會的森林：${points.length} 個小組，一組一棵樹`}>
    {trees.map((tree) => <G key={tree.key} transform={`translate(${tree.x} ${tree.y}) scale(${tree.scale})`}><Strokes strokes={tree.strokes} /></G>)}
    {own && label ? <Tag x={own.x} y={Math.min(own.y + 11, 240)} label={label} /> : null}
  </Frame>;
}, (left, right) => left.mine === right.mine && left.name === right.name && same(left.points, right.points) && same(left.kinds, right.kinds));

const styles = StyleSheet.create({ frame: { width: '100%', borderRadius: 12, overflow: 'hidden' }, sky: { position: 'absolute', width: '100%', height: '100%' } });
