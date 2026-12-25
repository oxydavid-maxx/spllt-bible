import { memo, useMemo, useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { PanelModal } from '../PanelModal';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { STARTED_NIGHT } from '../look';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { backgroundFor } from './backgrounds';
import { kindAt } from './treeKinds';
import { branchPicture, forestTrees, treePicture, type Stroke } from './watercolorModel';

const Strokes = ({ strokes }: { strokes: Stroke[] }) => <>{strokes.map((stroke, index) => <Path key={index} d={stroke.d} fill={stroke.fill} fillOpacity={stroke.opacity} />)}</>;
type Kind = 'branch' | 'tree' | 'forest';
/** One small picture behind, one drawing over it. Still: nothing moves, so nothing is drawn again until a number changes. */
const Painting = ({ kind, height, children }: { kind: Kind; height: number; children: ReactNode }) => <>
  <Image source={backgroundFor(kind)} fadeDuration={0} resizeMode="cover" style={[styles.sky, STARTED_NIGHT && styles.skyAtNight]} />
  <View style={styles.sky}><Svg width="100%" height="100%" viewBox={`0 0 336 ${height}`}>{children}</Svg></View>
</>;
/** Tapped: the same drawing about twice as large, to slide sideways (光佑 2026-12-24「圖要可以點下去然後放大」). Drawn only while it is open. */
function Frame({ kind, height, label, words, children }: { kind: Kind; height: number; label: string; words: readonly string[]; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useAutoUpdateHold(open, '圖放大著');
  return <>
    <Pressable accessibilityRole="imagebutton" accessibilityLabel={label} accessibilityHint="放大" onPress={() => setOpen(true)} style={[styles.frame, { aspectRatio: 336 / height }]}><Painting kind={kind} height={height}>{children}</Painting></Pressable>
    {open ? <Large kind={kind} height={height} label={label} words={words} onClose={() => setOpen(false)}>{children}</Large> : null}
  </>;
}
function Large({ kind, height, label, words, onClose, children }: { kind: Kind; height: number; label: string; words: readonly string[]; onClose: () => void; children: ReactNode }) {
  const screen = useWindowDimensions(), slide = useRef<ScrollView>(null);
  const tall = Math.min(screen.height * 0.62, screen.width * 1.5), wide = Math.max(screen.width, tall * 336 / height);
  return <PanelModal visible animationType="fade" statusBarTranslucent onRequestClose={onClose}><SafeAreaProvider><SafeAreaView accessibilityViewIsModal style={styles.large}>
    <Pressable accessibilityRole="button" accessibilityLabel="關閉" hitSlop={8} onPress={onClose} style={styles.close}><Text style={styles.closeText}>關閉</Text></Pressable>
    <View style={styles.middle}><ScrollView ref={slide} horizontal showsHorizontalScrollIndicator onContentSizeChange={() => slide.current?.scrollTo({ x: (wide - screen.width) / 2, y: 0, animated: false })} style={{ height: wide * height / 336, flexGrow: 0 }}>
      <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: wide, height: wide * height / 336 }}><Painting kind={kind} height={height}>{children}</Painting></View>
    </ScrollView>
      {/* What the leaves and fruit stand for: here, so the page itself stays a picture (光佑 2026-12-24「說明放進放大的那一頁」). */}
      <View style={styles.words}>{words.map((line) => <Text key={line} style={styles.word}>{line}</Text>)}</View></View>
  </SafeAreaView></SafeAreaProvider></PanelModal>;
}
const BLOSSOM: ReadonlySet<string> = new Set(['flower', 'tiny', 'cup', 'raceme']);
const bears = (kind?: number) => BLOSSOM.has(kindAt(kind).fruit) ? '一朵花' : '一顆果子';
const FOREST_WORDS = ['一棵樹是一個小組。', '分數越高，樹越高，果子越多。'];
/** The name on the viewer's own group's tree in 全教會. */
function Tag({ x, y, label }: { x: number; y: number; label: string }) {
  const wide = label.length * 12 + 14;
  return <G transform={`translate(${x} ${y})`}><Rect x={-wide / 2} y={-9} width={wide} height={18} rx={9} fill="#2B2926" /><SvgText textAnchor="middle" y={4.5} fontSize={12} fontWeight="700" fill="#FFFFFF">{label}</SvgText></G>;
}
const same = (left: readonly number[], right: readonly number[]) => left.length === right.length && left.every((value, index) => value === right[index]);

export const BranchArt = memo(function BranchArt({ daysRead, scores, kind, place = 0 }: { daysRead: number; scores: readonly number[]; kind?: number; /** Which member of the group: the way the bough leans. */ place?: number }) {
  const picture = useMemo(() => branchPicture(daysRead, scores, kind, place), [daysRead, scores, kind, place]);
  return <Frame kind="branch" height={214} words={['讀一天，一片葉子。', `答一天，${bears(kind)}，分數越高越大。`]} label={`我的枝子 (${kindAt(kind).name})：${daysRead} 片葉子，${scores.length} 顆果子`}><Strokes strokes={picture.strokes} /></Frame>;
}, (left, right) => left.daysRead === right.daysRead && left.kind === right.kind && left.place === right.place && same(left.scores, right.scores));

export const TreeArt = memo(function TreeArt({ name, points, daysRead, myDays, scores, myScores, places, place, kind }: { name: string; points: number; daysRead: number; myDays: number; scores: readonly number[]; myScores: readonly number[]; places: readonly number[]; place: number; kind?: number }) {
  const tree = useMemo(() => treePicture(points, daysRead, scores, myDays, kind, places, place, myScores), [points, daysRead, scores, myDays, kind, places, place, myScores]);
  return <Frame kind="tree" height={214} words={['一個人，一根枝子。', '大家讀得越多，葉子越多；答得越多，果子越多。', '清楚的那一枝是我。']} label={`${name}的樹 (${kindAt(kind).name})：${Math.max(1, places.length)} 根枝子，${points} 分，清楚的那一枝是我`}><G transform={`translate(${tree.x} ${tree.y}) scale(${tree.scale})`}><Strokes strokes={tree.picture.strokes} /></G></Frame>;
}, (left, right) => left.name === right.name && left.points === right.points && left.daysRead === right.daysRead && left.myDays === right.myDays && same(left.places, right.places) && left.place === right.place && same(left.myScores, right.myScores) && left.kind === right.kind && same(left.scores, right.scores));

export const ForestArt = memo(function ForestArt({ points, mine, kinds, name }: { points: readonly number[]; mine: number | null; kinds: readonly number[]; name: string | null }) {
  const trees = useMemo(() => forestTrees(points, mine, kinds), [points, mine, kinds]);
  const own = trees.find((tree) => tree.mine), label = name?.replace(/小組$/, '') ?? '';
  return <Frame kind="forest" height={250} words={FOREST_WORDS} label={`全教會的森林：${points.length} 個小組，一組一棵樹`}>
    {trees.map((tree) => <G key={tree.key} transform={`translate(${tree.x} ${tree.y}) scale(${tree.scale})`}><Strokes strokes={tree.strokes} /></G>)}
    {own && label ? <Tag x={own.x} y={Math.min(own.y + 11, 240)} label={label} /> : null}
  </Frame>;
}, (left, right) => left.mine === right.mine && left.name === right.name && same(left.points, right.points) && same(left.kinds, right.kinds));

const styles = StyleSheet.create({
  large: { flex: 1, backgroundColor: theme.colors.background }, middle: { flex: 1, justifyContent: 'center' },
  words: { paddingHorizontal: 20, paddingTop: 16 }, word: { color: theme.colors.ink, fontSize: 17, lineHeight: 28 },
  close: { alignSelf: 'flex-end', minHeight: 48, minWidth: 72, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }, closeText: { color: theme.colors.primaryText, fontSize: 17, fontWeight: '800' },
  frame: { width: '100%', borderRadius: 12, overflow: 'hidden', ...(STARTED_NIGHT ? { backgroundColor: theme.colors.background } : null) }, sky: { position: 'absolute', width: '100%', height: '100%' }, skyAtNight: { opacity: 0.3 } });
