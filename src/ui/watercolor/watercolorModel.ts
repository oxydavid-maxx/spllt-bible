import art from './watercolorArt.json';

/**
 * 我＝枝子和果子，小組＝樹，全教會＝森林 (光佑 2026-12-24, 第十七版). Every place was fixed when the picture was drawn
 * (watercolorArt.json), so a new day only adds: yesterday's leaves and fruit never move. Shapes of one colour are joined
 * into one path, so a whole year is about twenty things to draw and not fifteen hundred.
 */
export interface Stroke { d: string; fill: string; opacity: number }
export interface Picture { width: number; height: number; strokes: Stroke[] }
interface Art {
  sage: string[]; fruit: string[]; bark: string; trees: string[];
  branch: { limbs: Array<[number, string]>; leaves: Array<[string, number, number]>; fruits: Array<[number, number, number, number]> };
  tree: { own: { wood: string; leaves: string[]; tip: [number, number] }; wood: string; wash: Array<[string, number]>; leaves: Array<[string, number]>; fruits: Array<[number, number, number]> };
  /** Twelve shapes, and which one each place has. */
  crowns: Crown[]; shapeOf: number[]; own: Crown; places: Array<[number, number]>;
}
interface Crown { wood: string; soft: string[]; spots: Array<[number, number]> }
const data = art as unknown as Art;
export const YEAR_OF_DAYS = data.branch.leaves.length;
const OWN_TREE = '#B5443F', SHADE = '#8E2F33', OWN_WOOD = '#8A5A12', OWN_LEAF = '#E3A622';
/** Python's `(score / a whole year) ** .32`: small and large stay far apart, nothing is ever full and nothing shrinks. */
const YEAR_OF_POINTS = 60_000;
export const share = (points: number): number => (Math.max(0, points || 0) / YEAR_OF_POINTS) ** 0.32;
/** 0 to 1, whatever was sent. */
const ratio = (value: number): number => Math.min(1, Math.max(0, value || 0));

const n1 = (value: number) => Math.round(value * 10) / 10;
const disc = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${n1(r)} ${n1(r)} 0 1 0 ${n1(2 * r)} 0a${n1(r)} ${n1(r)} 0 1 0 ${n1(-2 * r)} 0Z`;
/** Where a shape starts. */
const startOf = (d: string): [number, number] => { const at = /^M(-?[\d.]+)[ ,]?(-?[\d.]+)/.exec(d); return [Number(at?.[1] ?? 0), Number(at?.[2] ?? 0)]; };
const joined = <T,>(items: readonly T[], colours: readonly string[], colourOf: (item: T) => number, d: (item: T) => string, opacity: number): Stroke[] => colours.flatMap((fill, index) => {
  const path = items.filter((item) => colourOf(item) === index).map(d).join('');
  return path ? [{ d: path, fill, opacity }] : [];
});
/** Fruit: its colour, a shade low on it, a light on it and a short stem. */
function fruit(items: ReadonlyArray<{ x: number; y: number; r: number; colour: number }>): Stroke[] {
  if (items.length === 0) return [];
  return [
    { d: items.map(({ x, y, r }) => `M${n1(x - 0.5)} ${n1(y - r - 3)}h1v3.5h-1Z`).join(''), fill: data.bark, opacity: 1 },
    ...joined(items, data.fruit, (item) => item.colour, ({ x, y, r }) => disc(x, y, r), 0.9),
    { d: items.map(({ x, y, r }) => disc(x - r * 0.25, y + r * 0.2, r * 0.6)).join(''), fill: SHADE, opacity: 0.18 },
    { d: items.map(({ x, y, r }) => disc(x + r * 0.3, y - r * 0.35, r * 0.22)).join(''), fill: '#FFFFFF', opacity: 0.7 },
  ];
}

/** `scores`: one for each day answered, in order, as a share of that day's full mark. */
export function branchPicture(daysRead: number, scores: readonly number[]): Picture {
  const { limbs, leaves, fruits } = data.branch;
  const shownLeaves = leaves.slice(0, Math.max(0, daysRead)), shownFruit = fruits.slice(0, scores.length);
  const limb = new Set<number>([0]);
  for (const at of [...shownLeaves.map((leaf) => leaf[2]), ...shownFruit.map((item) => item[3])]) for (let k = at; k >= 0 && !limb.has(k); k = limbs[k][0]) limb.add(k);
  return { width: 336, height: 214, strokes: [
    { d: limbs.filter((_, index) => limb.has(index)).map((item) => item[1]).join(''), fill: data.bark, opacity: 0.85 },
    ...joined(shownLeaves, data.sage, (leaf) => leaf[1], (leaf) => { const [x, y] = startOf(leaf[0]); return disc(x, y, 9 + (x * 7) % 8); }, 0.1),
    ...joined(shownLeaves, data.sage, (leaf) => leaf[1], (leaf) => leaf[0], 0.8),
    ...fruit(shownFruit.map(([x, y, colour], index) => ({ x, y, colour, r: 1.9 + 2.9 * ratio(scores[index]) ** 1.8 }))),
  ] };
}

const TREE = 200;
/**
 * A small group: as tall as its points, a leaf for a day somebody read, a fruit for each day it answered. One bough is
 * the viewer's own (光佑 2026-12-24: 「看得出來自己是哪一枝」), in gold; `tip`: where its name goes.
 */
export function treePicture(points: number, daysRead: number, scores: readonly number[], myDays = 0): { picture: Picture; scale: number; x: number; y: number; tip: [number, number] } {
  const size = share(points), tall = 14 + 188 * size, scale = tall / TREE;
  const wash = data.tree.wash.slice(0, Math.round(16 + 80 * size));
  const own = data.tree.own, mine = own.leaves.slice(0, Math.max(0, myDays));
  return { scale, x: 168, y: 198, tip: own.tip, picture: { width: 336, height: 214, strokes: [
    // Its shade on the ground, and washes that stay as wide on the screen as they were drawn, however small the tree.
    { d: `M-72 0a72 ${n1(7 / scale)} 0 1 0 144 0a72 ${n1(7 / scale)} 0 1 0 -144 0Z`, fill: '#4A4030', opacity: 0.14 },
    { d: data.tree.wood, fill: data.bark, opacity: 0.85 },
    ...joined(wash, data.sage, (item) => item[1], (item) => { const [x, y] = startOf(item[0]); return disc(x, y + 6, (12 + (Math.abs(x) * 7) % 8) / Math.max(scale, 0.3)); }, 0.26),
    ...joined(data.tree.leaves.slice(0, Math.max(0, daysRead - mine.length)), data.sage, (leaf) => leaf[1], (leaf) => leaf[0], 0.8),
    ...fruit(data.tree.fruits.slice(0, scores.length).map(([x, y, colour], index) => ({ x, y, colour, r: (2.4 + 3.6 * ratio(scores[index])) * 0.8 / Math.max(scale, 0.45) }))),
    // Over the fruit, in gold: green is everybody's, red is the fruit.
    { d: own.wood, fill: OWN_WOOD, opacity: 1 },
    ...(mine.length ? [{ d: mine.join(''), fill: OWN_LEAF, opacity: 0.95 }] : []),
  ] } };
}

export interface ForestTree { key: number; x: number; y: number; scale: number; mine: boolean; strokes: Stroke[] }
/** `points` in the server's order, 青年部 last: places[1] is the roomy one kept for it, places[0] is the viewer's own. */
export function forestTrees(points: readonly number[], mine: number | null): ForestTree[] {
  const wide = points.length - 1;
  let next = 2;
  const trees = points.map((score, index): ForestTree => {
    const own = index === mine;
    const place = data.places[own ? 0 : index === wide ? 1 : next++ % data.places.length];
    const crown = own ? data.own : data.crowns[data.shapeOf[index % data.shapeOf.length]], fill = own ? OWN_TREE : data.trees[index % data.trees.length];
    const size = share(score), tall = 9 + 74 * size, reach = tall * 0.42 + 6;
    const spots = crown.spots.slice(0, Math.floor(3 + 12 * size));
    return { key: index, mine: own, scale: tall / 100, x: Math.max(reach, Math.min(330 - reach, place[0])), y: place[1], strokes: [
      { d: 'M-24 0a24 4.5 0 1 0 48 0a24 4.5 0 1 0 -48 0Z', fill: '#4A4030', opacity: 0.13 },
      { d: crown.wood, fill: data.bark, opacity: 0.8 },
      ...crown.soft.map((d) => ({ d, fill, opacity: crown.soft.length === 1 ? 0.72 : 0.5 })),
      ...(spots.length ? [{ d: spots.map(([x, y]) => disc(x, y, Math.max(1.8, 110 / tall))).join(''), fill: data.fruit[index % 3], opacity: 1 }] : []),
    ] };
  });
  // The largest stand behind, the viewer's own in front: no group's tree is hidden by another's.
  return trees.sort((left, right) => Number(left.mine) - Number(right.mine) || right.scale - left.scale);
}
