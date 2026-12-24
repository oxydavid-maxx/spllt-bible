import { memo, useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { backgroundFor } from './backgrounds';
import { branchPicture, forestTrees, treePicture, type Stroke } from './watercolorModel';

const Strokes = ({ strokes }: { strokes: Stroke[] }) => <>{strokes.map((stroke, index) => <Path key={index} d={stroke.d} fill={stroke.fill} fillOpacity={stroke.opacity} />)}</>;
/** One small picture behind, one drawing over it. Still: nothing moves, so nothing is drawn again until a number changes. */
function Frame({ kind, height, label, children }: { kind: 'branch' | 'tree' | 'forest'; height: number; label: string; children: React.ReactNode }) {
  return <View accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.frame, { aspectRatio: 336 / height }]}>
    <Image source={backgroundFor(kind)} fadeDuration={0} resizeMode="cover" style={styles.sky} />
    <View style={styles.sky}><Svg width="100%" height="100%" viewBox={`0 0 336 ${height}`}>{children}</Svg></View>
  </View>;
}
const same = (left: readonly number[], right: readonly number[]) => left.length === right.length && left.every((value, index) => value === right[index]);

export const BranchArt = memo(function BranchArt({ daysRead, scores }: { daysRead: number; scores: readonly number[] }) {
  const picture = useMemo(() => branchPicture(daysRead, scores), [daysRead, scores]);
  return <Frame kind="branch" height={214} label={`我的枝子：${daysRead} 片葉子，${scores.length} 顆果子`}><Strokes strokes={picture.strokes} /></Frame>;
}, (left, right) => left.daysRead === right.daysRead && same(left.scores, right.scores));

export const TreeArt = memo(function TreeArt({ name, points, daysRead, scores }: { name: string; points: number; daysRead: number; scores: readonly number[] }) {
  const tree = useMemo(() => treePicture(points, daysRead, scores), [points, daysRead, scores]);
  return <Frame kind="tree" height={214} label={`${name}的樹：${points} 分`}><G transform={`translate(${tree.x} ${tree.y}) scale(${tree.scale})`}><Strokes strokes={tree.picture.strokes} /></G></Frame>;
}, (left, right) => left.name === right.name && left.points === right.points && left.daysRead === right.daysRead && same(left.scores, right.scores));

export const ForestArt = memo(function ForestArt({ points, mine, name }: { points: readonly number[]; mine: number | null; name: string | null }) {
  const trees = useMemo(() => forestTrees(points, mine), [points, mine]);
  const own = trees.find((tree) => tree.mine), label = name?.replace(/小組$/, '') ?? '', wide = label.length * 12 + 14;
  return <Frame kind="forest" height={250} label={`全教會的森林：${points.length} 個小組，一組一棵樹`}>
    {trees.map((tree) => <G key={tree.key} transform={`translate(${tree.x} ${tree.y}) scale(${tree.scale})`}><Strokes strokes={tree.strokes} /></G>)}
    {own && label ? <G transform={`translate(${own.x} ${Math.min(own.y + 11, 240)})`}><Rect x={-wide / 2} y={-9} width={wide} height={18} rx={9} fill="#2B2926" /><SvgText textAnchor="middle" y={4.5} fontSize={12} fontWeight="700" fill="#FFFFFF">{label}</SvgText></G> : null}
  </Frame>;
}, (left, right) => left.mine === right.mine && left.name === right.name && same(left.points, right.points));

const styles = StyleSheet.create({ frame: { width: '100%', borderRadius: 12, overflow: 'hidden' }, sky: { position: 'absolute', width: '100%', height: '100%' } });
