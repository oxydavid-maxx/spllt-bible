import { expect, it } from 'vitest';
import { colourMonth, DEFAULT_LOOK, getLook, parseLook, sceneMonth, setLook } from '../../src/ui/look';
import { MONTH_PALETTE, MONTH_PALETTES, STARTED_MONTH } from '../../src/ui/monthPalette';

it('follows the month until somebody chooses, and after anything unreadable', () => {
  for (const stored of [null, '', '{', '[]', '{"background":13}', '{"background":"photo","motion":"no"}', '{"background":2.5}']) expect(parseLook(stored)).toEqual(DEFAULT_LOOK);
  expect(parseLook('{"background":2,"motion":false}')).toEqual({ background: 2, motion: false });
  expect(parseLook('{"background":"plain"}')).toEqual({ background: 'plain', motion: true });
  expect(MONTH_PALETTE).toBe(MONTH_PALETTES[STARTED_MONTH - 1]);
});
it('gives the colours and the picture of one month: a chosen one all year, none on 素色, which keeps one colour', () => {
  const months = [1, 6, 12], of = (background: 'month' | 'plain' | number) => months.map((month) => [colourMonth({ background, motion: true }, month), sceneMonth({ background, motion: true }, month)]);
  expect(of('month')).toEqual([[1, 1], [6, 6], [12, 12]]);
  expect(of(2)).toEqual([[2, 2], [2, 2], [2, 2]]);
  expect(of('plain')).toEqual([[1, null], [1, null], [1, null]]);
});
it('changes one thing at a time, and works where nothing can be stored', () => {
  setLook({ background: 5 }); setLook({ motion: false });
  expect(getLook()).toEqual({ background: 5, motion: false });
  setLook(DEFAULT_LOOK);
});
