import art from './watercolorArt.json';
import { disc, fruitPath, kindAt, leafPath, LARGER, OVER, RISE, SHINES, STEMS } from './treeKinds';
import type { Stroke } from './watercolorModel';

/** 我的枝子's own drawing, put anywhere at any slant: leaves turn with it, fruit still hangs down (光佑 2026-12-25). */
export interface Slot { x: number; y: number; angle: number; size: number }
type Leaf = [number, number, number, number, number, number];
const { bark, branch } = art as unknown as { bark: string; branch: { limbs: Array<[number, string]>; leaves: Leaf[]; fruits: Array<[number, number, number, number]> } };
/** Where the drawing starts, and which way it runs. */
const BASE_Y = 188, AXIS = Math.atan2(-93, 270) * 180 / Math.PI;
const n1 = (value: number) => Math.round(value * 10) / 10;

/** A year of fruit is not a wall of it (光佑 2026-12-24「結滿有點爆掉」): past forty they are drawn smaller, and leaves show between them. */
export const crowded = (count: number): number => Math.min(1, (40 / Math.max(1, count)) ** 0.34);
/** 0 to 1, whatever was sent. */
export const ratio = (value: number): number => Math.min(1, Math.max(0, value || 0));
/** A point of the drawing, where `slot` puts it. */
export function placer({ x, y, angle, size }: Slot): (px: number, py: number) => [number, number] {
  const left = Math.cos(angle * Math.PI / 180) < -0.05, turn = angle - (left ? 180 - AXIS : AXIS), c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180);
  return (px, py) => { const a = (left ? -px : px) * size, b = (py - BASE_Y) * size; return [x + a * c - b * s, y + a * s + b * c]; };
}
/** `scores`: one share of full marks for each day answered, or how many plain ones for a decoration. */
export function bough(slot: Slot, days: number, scores: readonly number[] | number, kind: number): Stroke[] {
  const { angle, size } = slot, at = placer(slot), fruits = typeof scores === 'number' ? scores : scores.length;
  const tree = kindAt(kind), left = Math.cos(angle * Math.PI / 180) < -0.05, turn = angle - (left ? 180 - AXIS : AXIS), slim = Math.min(1, (90 / Math.max(1, days)) ** 0.22), small = crowded(fruits), bold = 1 / Math.max(0.4, Math.min(1, size)) ** 0.35;
  const leaves = branch.leaves.slice(0, Math.max(0, days)), hung = branch.fruits.slice(0, Math.max(0, fruits)), limb = new Set<number>([0, 1]);
  for (const from of [...leaves.map((leaf) => leaf[5]), ...hung.map((item) => item[3])]) for (let k = from; k >= 0 && !limb.has(k); k = branch.limbs[k][0]) limb.add(k);
  const placed = leaves.map(([px, py, slant, length, colour]) => { const [lx, ly] = at(px, py); return { x: lx, y: ly, slant: (left ? 180 - slant : slant) + turn, length: length * size * slim * bold, colour, r: (9 + (px * 7) % 8) * size }; });
  const shape = tree.fruit, over = OVER[shape], items = hung.map(([px, py, colour], index) => { const [fx, fy] = at(px, py); return { x: fx, y: fy - (RISE[shape] ?? 0) * size, colour, r: (typeof scores === 'number' ? 5 : (2.4 + 3.4 * ratio(scores[index]) ** 1.8) * small * bold) * size * (LARGER[shape] ?? 1) }; });
  const by = <T extends { colour: number }>(list: T[], colours: readonly string[], d: (item: T) => string, opacity: number): Stroke[] => colours.map((fill, index) => ({ fill, opacity, d: list.filter((item) => item.colour % colours.length === index).map(d).join('') }));
  return [
    { d: branch.limbs.filter((_, index) => limb.has(index)).map(([, d]) => d.replace(/(-?\d*\.?\d+) (-?\d*\.?\d+)/g, (_, px: string, py: string) => at(Number(px), Number(py)).map(n1).join(' '))).join(''), fill: bark, opacity: 0.85 },
    ...by(placed, tree.leaves, (leaf) => disc(leaf.x, leaf.y, leaf.r), 0.1),
    ...by(placed, tree.leaves, (leaf) => leafPath(tree.leaf, leaf.x, leaf.y, leaf.slant, leaf.length), 0.85),
    ...(STEMS.has(shape) ? [{ d: items.map((item) => `M${n1(item.x - 0.5 * size)} ${n1(item.y - item.r - 3 * size)}h${n1(size)}v${n1(3.5 * size)}h${n1(-size)}Z`).join(''), fill: bark, opacity: 1 }] : []),
    ...by(items, tree.fruits, (item) => fruitPath(shape, item.x, item.y, item.r), 0.95),
    ...(over ? [{ d: items.map((item) => over.d(item.x, item.y, item.r)).join(''), fill: over.fill, opacity: 0.9 }] : []),
    ...(SHINES.has(shape) ? [{ d: items.map((item) => disc(item.x + item.r * 0.3, item.y - item.r * 0.3, item.r * 0.2)).join(''), fill: '#FFFFFF', opacity: 0.7 }] : []),
  ].filter((stroke) => stroke.d);
}
