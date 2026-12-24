import art from './watercolorArt.json';
import { disc, fruitPath, kindAt, leafPath, LARGER, OVER, PLAIN_KIND, RISE, SHINES, STEMS, type TreeKind } from './treeKinds';

/**
 * 我＝枝子和果子，小組＝樹，全教會＝森林 (光佑 2026-12-24, 第十七版), each in the small group's own kind of tree (treeKinds.ts).
 * Every place was fixed when the picture was drawn (watercolorArt.json), so a new day only adds: yesterday's leaves and
 * fruit never move. Shapes of one colour are joined into one path: a whole year is about twenty things to draw.
 */
export interface Stroke { d: string; fill: string; opacity: number }
export interface Picture { width: number; height: number; strokes: Stroke[] }
/** x, y, the way it points in degrees, its length, which of the colours. */
type Leaf = [number, number, number, number, number];
interface Big {
  own: { wood: string; leaves: Array<[number, number, number, number]>; tip: [number, number] };
  wood: string; wash: Array<[number, number, number]>; leaves: Leaf[]; fruits: Array<[number, number, number]>;
}
interface Art {
  bark: string;
  branch: { limbs: Array<[number, string]>; leaves: Array<[...Leaf, number]>; fruits: Array<[number, number, number, number]> };
  /** The group's tree: round, in tiers, a flame. */
  bigs: Big[];
  /** Twelve shapes, the last two in tiers, and which one each place has. */
  crowns: Crown[]; shapeOf: number[]; own: Crown; cypress: Crown; places: Array<[number, number]>;
}
interface Crown { wood: string; soft: string[]; spots: Array<[number, number]> }
const data = art as unknown as Art;
export const YEAR_OF_DAYS = data.branch.leaves.length;
/** A year of fruit is not a wall of it (光佑 2026-12-24「結滿有點爆掉」): past forty they are drawn smaller, and leaves show between them. */
const crowded = (count: number): number => Math.min(1, (40 / Math.max(1, count)) ** 0.34);
const SHADE = '#8E2F33', OWN_WOOD = '#8A5A12', OWN_LEAF = '#E3A622';
/** `(score / a whole year) ** .32`: 0 to about 1. The heights differ a little by it, leaves and fruit a lot (光佑 2026-12-24). */
const YEAR_OF_POINTS = 60_000;
export const share = (points: number): number => (Math.max(0, points || 0) / YEAR_OF_POINTS) ** 0.32;
/** 0 to 1, whatever was sent. */
const ratio = (value: number): number => Math.min(1, Math.max(0, value || 0));

const n1 = (value: number) => Math.round(value * 10) / 10;
const joined = <T,>(items: readonly T[], colours: readonly string[], colourOf: (item: T) => number, d: (item: T) => string, opacity: number): Stroke[] => colours.flatMap((fill, index) => {
  const path = items.filter((item) => colourOf(item) % colours.length === index).map(d).join('');
  return path ? [{ d: path, fill, opacity }] : [];
});
/** Fruit or flowers of a kind: a short stem, the body, what lies over it, a shade low on it and a light on it. */
function fruit(kind: TreeKind, places: ReadonlyArray<{ x: number; y: number; r: number; colour: number }>): Stroke[] {
  if (places.length === 0) return [];
  const shape = kind.fruit, over = OVER[shape], rise = RISE[shape] ?? 0, larger = LARGER[shape] ?? 1;
  const items = places.map((place) => ({ ...place, y: place.y - rise, r: place.r * larger }));
  return [
    ...(STEMS.has(shape) ? [{ d: items.map(({ x, y, r }) => `M${n1(x - 0.5)} ${n1(y - r - 3)}h1v3.5h-1Z`).join(''), fill: data.bark, opacity: 1 }] : []),
    ...joined(items, kind.fruits, (item) => item.colour, ({ x, y, r }) => fruitPath(shape, x, y, r), 0.95),
    ...(over ? [{ d: items.map(({ x, y, r }) => over.d(x, y, r)).join(''), fill: over.fill, opacity: 0.9 }] : []),
    ...(SHINES.has(shape) ? [
      { d: items.map(({ x, y, r }) => disc(x - r * 0.2, y + r * 0.25, r * 0.5)).join(''), fill: SHADE, opacity: 0.12 },
      { d: items.map(({ x, y, r }) => disc(x + r * 0.3, y - r * 0.3, r * 0.2)).join(''), fill: '#FFFFFF', opacity: 0.7 },
    ] : []),
  ];
}

/** `scores`: one for each day answered, in order, as a share of that day's full mark. `kind`: the small group's. */
export function branchPicture(daysRead: number, scores: readonly number[], kind: number = PLAIN_KIND): Picture {
  const { limbs, leaves, fruits } = data.branch, tree = kindAt(kind);
  const shownLeaves = leaves.slice(0, Math.max(0, daysRead)), shownFruit = fruits.slice(0, scores.length);
  const small = crowded(scores.length), slim = Math.min(1, (90 / Math.max(1, daysRead)) ** 0.22), over = scores.length > 40 ? shownLeaves.filter((_, index) => index % 3 === 0) : [];
  const limb = new Set<number>([0]);
  for (const at of [...shownLeaves.map((leaf) => leaf[5]), ...shownFruit.map((item) => item[3])]) for (let k = at; k >= 0 && !limb.has(k); k = limbs[k][0]) limb.add(k);
  return { width: 336, height: 214, strokes: [
    { d: limbs.filter((_, index) => limb.has(index)).map((item) => item[1]).join(''), fill: data.bark, opacity: 0.9 },
    ...joined(shownLeaves, tree.leaves, (leaf) => leaf[4], ([x, y]) => disc(x, y, 9 + (x * 7) % 8), 0.1),
    ...joined(shownLeaves, tree.leaves, (leaf) => leaf[4], ([x, y, turn, length]) => leafPath(tree.leaf, x, y, turn, length * slim), 0.85),
    ...fruit(tree, shownFruit.map(([x, y, colour], index) => ({ x, y, colour, r: (2.4 + 3.4 * ratio(scores[index]) ** 1.8) * small }))),
    ...joined(over, tree.leaves, (leaf) => leaf[4], ([x, y, turn, length]) => leafPath(tree.leaf, x, y, turn, length * slim), 0.92),
  ] };
}

/** A leaf a day at first; after `plain` leaves ever more slowly, never full: a large group reads 9,000 days in a year. */
export const leavesShown = (days: number, plain: number, all: number, slow: number): number =>
  days <= plain ? Math.max(0, Math.floor(days)) : Math.floor(plain + (all - plain) * (1 - Math.exp((plain - days) / slow)));
/** Its crown reaches a fifth above 200: at the top score it just fits the picture. */
const TREE = 200;
/**
 * A small group: a little taller for its points, a leaf for a day somebody read, a fruit for each day it answered. One
 * bough is the viewer's own (光佑 2026-12-24: 「看得出來自己是哪一枝」), in gold; `tip`: where its name goes.
 */
export function treePicture(points: number, daysRead: number, scores: readonly number[], myDays = 0, kind: number = PLAIN_KIND): { picture: Picture; scale: number; x: number; y: number; tip: [number, number] } {
  const tree = kindAt(kind), big = data.bigs[tree.shape === 'round' ? 0 : tree.shape === 'fir' ? 1 : 2];
  const size = share(points), tall = 118 + 42 * size, scale = tall / TREE;
  const wash = big.wash.slice(0, Math.round(8 + 100 * size)), own = big.own, mine = own.leaves.slice(0, leavesShown(myDays, 20, own.leaves.length, 90));
  const others = leavesShown(daysRead - myDays, 60, big.leaves.length, 2_500);
  return { scale, x: 152, y: 202, tip: own.tip, picture: { width: 336, height: 214, strokes: [
    // Its shade on the ground.
    { d: `M-72 0a72 ${n1(7 / scale)} 0 1 0 144 0a72 ${n1(7 / scale)} 0 1 0 -144 0Z`, fill: '#4A4030', opacity: 0.14 },
    { d: big.wood, fill: data.bark, opacity: 0.88 },
    ...joined(wash, tree.leaves, (item) => item[2], ([x, y]) => disc(x, y + 6, (tree.shape === 'round' ? 18 : 9) + (Math.abs(x) * 7) % 8), 0.24),
    ...joined(big.leaves.slice(0, others), tree.leaves, (leaf) => leaf[4], ([x, y, turn, length]) => leafPath(tree.leaf, x, y, turn, length), 0.85),
    ...fruit(tree, big.fruits.slice(0, scores.length).map(([x, y, colour], index) => ({ x, y, colour, r: (2.4 + 3.6 * ratio(scores[index])) * 0.8 * crowded(scores.length) / Math.max(scale, 0.45) }))),
    // Over the fruit, in gold.
    { d: own.wood, fill: OWN_WOOD, opacity: 1 },
    ...(mine.length ? [{ d: mine.map(([x, y, turn, length]) => leafPath(tree.leaf, x, y, turn, length)).join(''), fill: OWN_LEAF, opacity: 0.95 }] : []),
  ] } };
}

export interface ForestTree { key: number; x: number; y: number; scale: number; mine: boolean; strokes: Stroke[] }
/** `points` in the server's order, 青年部 last: places[1] is the roomy one kept for it, places[0] is the viewer's own. `kinds`: each one's kind. */
export function forestTrees(points: readonly number[], mine: number | null, kinds: readonly number[] = []): ForestTree[] {
  const wide = points.length - 1;
  let next = 2;
  const trees = points.map((score, index): ForestTree => {
    const own = index === mine, kind = kindAt(kinds[index] ?? index);
    const place = data.places[own ? 0 : index === wide ? 1 : next++ % data.places.length];
    const crown = kind.shape === 'cypress' ? data.cypress : kind.shape === 'fir' ? data.crowns[10 + index % 2] : own ? data.own : data.crowns[data.shapeOf[index % data.shapeOf.length] % 10];
    const size = share(score), tall = (own ? 38 : 34) + 34 * size, reach = tall * 0.42 + 6;
    const spots = crown.spots.slice(0, score > 0 ? Math.floor(2 + 20 * size) : 0);
    return { key: index, mine: own, scale: tall / 100, x: Math.max(reach, Math.min(330 - reach, place[0])), y: place[1], strokes: [
      { d: 'M-24 0a24 4.5 0 1 0 48 0a24 4.5 0 1 0 -48 0Z', fill: '#4A4030', opacity: 0.13 },
      { d: crown.wood, fill: data.bark, opacity: 0.8 },
      ...crown.soft.map((d, layer) => ({ d, fill: kind.leaves[layer % kind.leaves.length], opacity: crown.soft.length === 1 ? 0.72 : 0.34 + 0.4 * ratio(size * 1.6) })),
      ...(spots.length ? [{ d: spots.map(([x, y]) => disc(x, y, Math.max(2, 150 / tall))).join(''), fill: kind.fruits[0], opacity: 1 }] : []),
    ] };
  });
  // The largest stand behind, the viewer's own in front: no group's tree is hidden by another's.
  return trees.sort((left, right) => Number(left.mine) - Number(right.mine) || right.scale - left.scale);
}
