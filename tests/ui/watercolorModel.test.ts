import { describe, expect, it } from 'vitest';
import { TREE_KINDS } from '../../src/ui/watercolor/treeKinds';
import { boughSlot, branchPicture, forestTrees, MOST_BOUGHS, share, treePicture, YEAR_OF_DAYS } from '../../src/ui/watercolor/watercolorModel';

const count = (picture: { strokes: Array<{ d: string }> }) => picture.strokes.reduce((sum, stroke) => sum + (stroke.d.match(/M/g) ?? []).length, 0);
describe('我的枝子、小組的樹、全教會的森林', () => {
  it('only adds: every leaf and fruit of a day is where it was the day before, for a whole year', () => {
    // Where a leaf starts and where a fruit hangs; past forty fruit they are only drawn smaller.
    const places = (day: number) => branchPicture(day, Array.from({ length: day }, (_, index) => (index % 5 + 1) / 5)).strokes.flatMap((stroke) => stroke.opacity === 0.85
      ? [...stroke.d.matchAll(/M(-?[\d.]+ -?[\d.]+)C/g)].map((one) => one[1])
      : stroke.opacity === 0.95 ? [...stroke.d.matchAll(/M(-?[\d.]+) (-?[\d.]+)a(-?[\d.]+)/g)].map((one) => `${Math.round(Number(one[1]) + Number(one[3]))} ${one[2]}`) : []);
    let before: string[] = [];
    for (let day = 26; day <= YEAR_OF_DAYS; day += 26) {
      const now = places(day), near = new Set(now.flatMap((one) => { const [x, y] = one.split(' ').map(Number); return [one, `${x - 1} ${y}`, `${x + 1} ${y}`]; }));
      expect([now.length, before.filter((one) => !near.has(one))]).toEqual([day * 2, []]);
      before = now;
    }
    expect(YEAR_OF_DAYS).toBe(313);
  });
  it('stays light: a full year is a few dozen shapes to draw, built in a moment', () => {
    const full = Array.from({ length: 313 }, () => 1), started = performance.now();
    const branch = branchPicture(313, full), tree = treePicture(60_000, 313, full), forest = forestTrees(Array.from({ length: 27 }, (_, index) => index * 900), 3);
    expect(performance.now() - started).toBeLessThan(120);
    expect([branch.strokes.length <= 19, tree.picture.strokes.length <= 20, forest.reduce((sum, item) => sum + item.strokes.length, 0) <= 180]).toEqual([true, true, true]);
    expect(count(branch)).toBeGreaterThan(313 * 4);
  });
  it('draws nothing it was not given, and never breaks on more than a year or on nothing', () => {
    expect(branchPicture(0, []).strokes).toHaveLength(1);
    expect(() => [branchPicture(500, Array(500).fill(1)), treePicture(0, 0, []), forestTrees([], null), forestTrees([0], 0)]).not.toThrow();
    expect(JSON.stringify([branchPicture(3, [Number.NaN]), forestTrees([-5, 10], 1)])).not.toContain('NaN');
  });
  it('is a little taller for a higher score, and the viewer’s own tree stands in front', () => {
    const heights = [0, 420, 7_598, 60_000].map((points) => Math.round(treePicture(points, 0, []).scale * 216));
    expect(heights).toEqual([118, 127, 140, 160].map((tall) => expect.closeTo(tall, -0.5)));
    expect(share(2_000)).toBeGreaterThan(share(1_000));
    const trees = forestTrees([900, 5_000, 300, 7_000], 2);
    expect([trees.at(-1)!.mine, trees.filter((tree) => tree.mine)]).toEqual([true, [expect.objectContaining({ key: 2 })]]);
    expect(trees.every((tree) => tree.x > 0 && tree.x < 336)).toBe(true);
  });
  it('draws all 27 kinds with their own leaf and fruit, with no broken number, in the round, the tiers and the flame', () => {
    expect(new Set(TREE_KINDS.map((kind) => kind.name)).size).toBe(27);
    const pictures = TREE_KINDS.map((_, index) => JSON.stringify([branchPicture(40, [1, 0.5], index), treePicture(900, 60, [1, 0.5], 12, index).picture]));
    expect(new Set(pictures).size).toBe(27);
    expect(pictures.filter((picture) => /NaN|undefined|e-\d/.test(picture))).toEqual([]);
    expect(JSON.stringify(forestTrees([5, 6], 0, [21, 3])[1].strokes)).toContain(TREE_KINDS[21].leaves[0]);
  });
});

it('no points is no fruit', () => {
  const mine = (points: number) => forestTrees([points, 0, 0], 0, [5, 6, 7]).find((tree) => tree.mine)!.strokes.map((stroke) => stroke.fill);
  expect([mine(0).includes(TREE_KINDS[5].fruits[0]), mine(50).includes(TREE_KINDS[5].fruits[0])]).toEqual([false, true]);
});

it('one more member is one more bough, every one leaning its own way, and nobody else’s moves (光佑 2026-12-25)', () => {
  const slots = Array.from({ length: MOST_BOUGHS }, (_, place) => boughSlot(place));
  expect(new Set(slots.map((slot) => `${slot.x} ${slot.y} ${slot.angle}`)).size).toBe(MOST_BOUGHS);
  expect(new Set(slots.slice(0, 20).map((slot) => slot.angle)).size).toBe(20);
  const wood = (members: number) => treePicture(500, members * 20, [1, 1], 20, 5, Array.from({ length: members }, (_, place) => place), 0, [1]).picture.strokes[2].d;
  expect([wood(4).length > wood(3).length, wood(12).length > wood(11).length]).toEqual([true, true]);
});
it('one’s own page is the same bough, leaning the same way, and still only adds', () => {
  const at = (day: number) => branchPicture(day, [1], 5, 4).strokes[0].d;
  expect(at(200).includes(at(40).slice(0, 60))).toBe(true);
  expect(new Set([0, 1, 2, 3].map((place) => branchPicture(30, [1, 0.5], 5, place).strokes[0].d)).size).toBe(4);
  const inside = (d: string) => (d.match(/-?\d+\.?\d*/g) ?? []).map(Number).every((value) => value > -30 && value < 366);
  expect(Array.from({ length: MOST_BOUGHS }, (_, place) => inside(branchPicture(300, [], 5, place).strokes[0].d)).every(Boolean)).toBe(true);
});
it('the largest group in its fullest year is still a few shapes, built in a moment', () => {
  const full = Array.from({ length: 313 }, () => 1), started = performance.now(), { picture } = treePicture(60_000, 313 * 60, full, 313, 5, Array.from({ length: 60 }, (_, place) => place), 7, full);
  expect(performance.now() - started).toBeLessThan(150);
  expect([picture.strokes.length <= 24, picture.strokes.reduce((sum, stroke) => sum + stroke.d.length, 0) < 400_000, JSON.stringify(picture).includes('NaN')]).toEqual([true, true, false]);
});
it('the tree goes on growing all year, one’s own bough and the others', () => {
  const size = (days: number) => { const { strokes } = treePicture(500, days * 5, Array(days).fill(1), days, 5, [0, 1, 2, 3, 4], 0, Array(days).fill(1)).picture; return [strokes.find((stroke) => stroke.opacity === 0.11)!.d.length, strokes.filter((stroke) => stroke.opacity === 0.62).reduce((sum, stroke) => sum + stroke.d.length, 0)]; };
  const [half, whole] = [size(150), size(300)];
  expect([whole[0] > half[0], whole[1] > half[1]]).toEqual([true, true]);
});
