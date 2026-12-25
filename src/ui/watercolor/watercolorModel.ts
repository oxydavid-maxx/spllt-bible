import art from './watercolorArt.json';
import { bough, crowded, placer, ratio, type Slot } from './bough';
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
const SHADE = '#8E2F33';
/** `(score / a whole year) ** .32`: 0 to about 1. The heights differ a little by it, leaves and fruit a lot (光佑 2026-12-24). */
const YEAR_OF_POINTS = 60_000;
export const share = (points: number): number => (Math.max(0, points || 0) / YEAR_OF_POINTS) ** 0.32;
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
export function branchPicture(daysRead: number, scores: readonly number[], kind: number = PLAIN_KIND, place = 0): Picture {
  // The first member's is the drawing as it is; the others' lean the way they do in the group's tree (光佑 2026-12-25).
  if (place > 0) return { width: 336, height: 214, strokes: bough(ownSlot(place), daysRead, scores, kind) };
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

/** Its crown reaches a fifth above 200: with the topmost leaves it just fits the picture. */
const TREE = 216;
/** Where each member's bough grows on the tree, in the order they came: x, y, the way it points, its size. A new member adds one; nobody else's moves (光佑 2026-12-25「多一個人就多一枝」). */
const SPOTS: ReadonlyArray<readonly [number, number, number, number]> = [[30, -95, -14, 0.36], [-12, -128, -165, 0.33], [20, -160, -75, 0.31], [74, -141, -38, 0.29], [-20, -141, -130, 0.29], [60, -108, 8, 0.28], [-12, -180, -105, 0.25], [2, -104, 174, 0.28], [32, -185, -58, 0.25], [110, -155, -20, 0.23], [-60, -170, -150, 0.23], [50, -125, -55, 0.27], [-40, -158, -98, 0.23], [95, -150, -70, 0.23], [5, -150, -88, 0.26], [120, -160, 12, 0.21], [-66, -174, 175, 0.2], [40, -192, -92, 0.21], [84, -122, 24, 0.21], [-30, -148, 160, 0.21]];
/** After twenty, smaller ones beside those, leaning a little further each round. */
export const MOST_BOUGHS = 60;
export function boughSlot(place: number): Slot {
  const at = Math.max(0, Math.floor(place)) % MOST_BOUGHS, round = Math.floor(at / SPOTS.length), [x, y, angle, size] = SPOTS[at % SPOTS.length];
  return { x, y, angle: angle + [0, 26, -26][round], size: size * 0.82 ** round };
}
/** One's own page: the same bough leaning the same way, as large as the picture holds in a whole year. */
function ownSlot(place: number): Slot {
  const { angle } = boughSlot(place), at = placer({ x: 0, y: 0, angle, size: 1 }), spots = [[0, 188], ...data.branch.leaves].map(([x, y]) => at(x, y));
  const across = spots.map(([x]) => x), down = spots.map(([, y]) => y), [left, right, top, low] = [Math.min(...across), Math.max(...across), Math.min(...down), Math.max(...down)];
  const size = Math.min(300 / (right - left), 184 / (low - top));
  return { x: 168 - (left + right) / 2 * size, y: 108 - (top + low) / 2 * size, angle, size };
}
/** One's own bough on the tree: clear among the pale ones, and simpler than on one's own page, a few brush marks and a few fruit (光佑 2026-12-25). */
function ownOnTree(slot: Slot, days: number, answered: number, kind: number): Stroke[] {
  const tree = kindAt(kind), { limbs, leaves, fruits } = data.branch, at = placer(slot), shown = leaves.slice(0, Math.max(0, days)), limb = new Set<number>([0, 1]);
  for (const leaf of shown) for (let n = leaf[5]; n >= 0 && !limb.has(n); n = limbs[n][0]) limb.add(n);
  // Every one at first, then now and then: it only adds, and never crowds.
  return [
    { d: [...limb].map((n) => limbs[n][1].replace(/(-?\d*\.?\d+) (-?\d*\.?\d+)/g, (_, x: string, y: string) => at(Number(x), Number(y)).map(n1).join(' '))).join(''), fill: data.bark, opacity: 0.95 },
    // A light edge, so that it stands out where the whole tree is one colour (銀杏).
    { d: shown.filter((_, n) => n < 30 || n % 6 === 0).map(([x, y]) => { const [px, py] = at(x, y); return disc(px, py, 7 + Math.abs(px * 3) % 2.5); }).join(''), fill: '#FFFFFF', opacity: 0.4 },
    ...joined(shown.filter((_, n) => n < 30 || n % 6 === 0), tree.leaves, (leaf) => leaf[4], ([x, y]) => { const [px, py] = at(x, y); return disc(px, py, 4.5 + Math.abs(px * 3) % 2.5); }, 0.62),
    ...fruit(tree, fruits.slice(0, Math.max(0, answered)).filter((_, n) => n < 8 || n % 20 === 0).map(([x, y, colour]) => { const [px, py] = at(x, y); return { x: px, y: py, colour, r: 2.7 }; })),
  ];
}
/**
 * A small group: a little taller for its points, and a bough for each member. One's own is drawn clearly, as on one's own
 * page; the others' run together like wet paint, with a leaf or a fruit here and there for what they read and answered.
 */
export function treePicture(points: number, daysRead: number, scores: readonly number[], myDays = 0, kind: number = PLAIN_KIND, places: readonly number[] = [], place = 0, myScores: readonly number[] = []): { picture: Picture; scale: number; x: number; y: number } {
  const tree = kindAt(kind), { limbs, leaves, fruits } = data.branch, scale = (118 + 42 * share(points)) / TREE, spots = [...new Set(places.map((one) => one % MOST_BOUGHS))].filter((one) => one !== place % MOST_BOUGHS), many = spots.length + 1;
  const each = Math.max(0, daysRead - myDays) / Math.max(1, places.length - 1), wood: string[] = [], washes = tree.leaves.map((): [string[], string[]] => [[], []]), dots: string[] = [];
  for (const k of spots) {
    const at = placer(boughSlot(k)), days = Math.round(leaves.length * (1 - Math.exp(-each * (0.75 + (k * 37 % 10) / 20) / 180))), limb = new Set<number>([0, 1]), shown = leaves.slice(0, days);
    // More members, fewer brush marks each: the whole tree stays about as much to draw.
    const step = Math.max(1, Math.round(many / 12));
    for (const leaf of shown.slice(0, Math.ceil(150 / step ** 1.5))) for (let n = leaf[5]; n >= 0 && !limb.has(n); n = limbs[n][0]) limb.add(n);
    for (const n of limb) wood.push(limbs[n][1].replace(/(-?\d*\.?\d+) (-?\d*\.?\d+)/g, (_, x: string, y: string) => at(Number(x), Number(y)).map(n1).join(' ')));
    shown.forEach(([x, y, , , colour], n) => { const [px, py] = at(x, y), wash = washes[colour % tree.leaves.length]; if ((n + k) % (5 * step) === 0) wash[0].push(disc(px, py, 11 + Math.abs(px * 3) % 4)); if ((n + k) % (3 * step) === 0) wash[1].push(disc(px, py, 6.5 + Math.abs(px * 3) % 4)); });
    fruits.slice(0, Math.min(days, scores.length)).forEach(([x, y], n) => { if ((n + k) % (9 * step) === 0) dots.push(disc(...at(x, y), 2.6)); });
  }
  return { scale, x: 152, y: 202, picture: { width: 336, height: 214, strokes: [
    // Its shade on the ground.
    { d: `M-72 0a72 ${n1(7 / scale)} 0 1 0 144 0a72 ${n1(7 / scale)} 0 1 0 -144 0Z`, fill: '#4A4030', opacity: 0.14 },
    { d: data.bigs[0].wood, fill: data.bark, opacity: 0.5 },
    { d: wood.join(''), fill: data.bark, opacity: 0.26 },
    ...washes.flatMap(([wide, near], n) => [{ d: wide.join(''), fill: tree.leaves[n], opacity: 0.11 }, { d: near.join(''), fill: tree.leaves[n], opacity: 0.12 }]),
    { d: dots.join(''), fill: tree.fruits[0], opacity: 0.22 },
    ...ownOnTree(boughSlot(place), myDays, myScores.length, kind),
  ].filter((stroke) => stroke.d) } };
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
