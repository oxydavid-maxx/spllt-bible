import { expect, it } from 'vitest';
import { approvedProblems } from '../../scripts/screens/approvedGate';

const all = () => true;
it('publishes only when every approved page was compared on this code, and differs only for a reason he was told', () => {
  const same = { result: 'same' }, tree = 't';
  expect(approvedProblems(['a', 'b'], { tree, pages: { a: same, b: same } }, tree, all)).toEqual([]);
  expect(approvedProblems(['a', 'b'], { tree, pages: { a: same } }, tree, all)).toEqual(['b：沒有比']);
  expect(approvedProblems(['a'], { tree: 'older', pages: { a: same } }, tree, all)).toHaveLength(1);
  expect(approvedProblems(['a'], { tree, pages: { a: same } }, tree, () => false)).toEqual(['a：沒有 App 畫面']);
  expect(approvedProblems(['a'], { tree, pages: { a: { result: 'different', why: 'later', what: 'x', told: 'y' } } }, tree, all)).toHaveLength(1);
  expect(approvedProblems(['a'], { tree, pages: { a: { result: 'different', why: 'memory', what: 'x' } } }, tree, all)).toHaveLength(1);
  expect(approvedProblems(['a'], { tree, pages: { a: { result: 'different', why: 'memory', what: 'x', told: 'y' } } }, tree, all)).toEqual([]);
});
