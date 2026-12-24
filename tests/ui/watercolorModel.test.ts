import { describe, expect, it } from 'vitest';
import { TREE_KINDS } from '../../src/ui/watercolor/treeKinds';
import { branchPicture, forestTrees, share, treePicture, YEAR_OF_DAYS } from '../../src/ui/watercolor/watercolorModel';

const count = (picture: { strokes: Array<{ d: string }> }) => picture.strokes.reduce((sum, stroke) => sum + (stroke.d.match(/M/g) ?? []).length, 0);
describe('我的枝子、小組的樹、全教會的森林', () => {
  it('only adds: every leaf and fruit of a day is where it was the day before, for a whole year', () => {
    let before: string[] = [];
    for (let day = 1; day <= YEAR_OF_DAYS; day += 1) {
      const parts = branchPicture(day, Array.from({ length: day }, (_, index) => (index % 5 + 1) / 5)).strokes.slice(1).flatMap((stroke) => stroke.d.split(/(?=M)/));
      if (day % 26 === 0) { const now = new Set(parts); expect(before.every((part) => now.has(part))).toBe(true); before = parts; }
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
    const heights = [0, 420, 7_598, 60_000].map((points) => Math.round(treePicture(points, 0, []).scale * 200));
    expect(heights).toEqual([118, 133, 156, 192].map((tall) => expect.closeTo(tall, -0.5)));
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
