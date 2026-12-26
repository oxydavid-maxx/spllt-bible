import { expect, it } from 'vitest';
import { colourMonth, DEFAULT_LOOK, firstOpenOf, getLook, isNight, parseLook, sceneMonth, setLook, STARTED_NIGHT } from '../../src/ui/look';
import { MONTH_PALETTE, MONTH_PALETTES, STARTED_MONTH } from '../../src/ui/monthPalette';

it('follows the month until somebody chooses, and after anything unreadable', () => {
  for (const stored of [null, '', '{', '[]', '{"background":13}', '{"background":"photo","motion":"no"}', '{"background":2.5}', '{"night":"later"}']) expect(parseLook(stored)).toEqual(DEFAULT_LOOK);
  expect(parseLook('{"background":2,"motion":false}')).toEqual({ background: 2, motion: false, night: 'light' });
  expect(parseLook('{"background":"plain"}')).toEqual({ background: 'plain', motion: true, night: 'light' });
  expect(MONTH_PALETTE).toBe(MONTH_PALETTES[STARTED_MONTH - 1]);
});
it('is white until somebody chooses; 晚上自動 written down before that was nobody\'s own choice (光佑 2026-12-26)', () => {
  const of = (stored: object) => parseLook(JSON.stringify({ background: 2, motion: true, ...stored })).night;
  expect([of({ night: 'auto' }), of({ night: 'auto', v: 2 }), of({ night: 'dark' }), of({ night: 'system' })]).toEqual(['light', 'auto', 'dark', 'system']);
});
it('gives the colours and the picture of one month: a chosen one all year, none on 素色, which keeps one colour', () => {
  const months = [1, 6, 12], of = (background: 'month' | 'plain' | number) => months.map((month) => [colourMonth({ ...DEFAULT_LOOK, background }, month), sceneMonth({ ...DEFAULT_LOOK, background }, month)]);
  expect(of('month')).toEqual([[1, 1], [6, 6], [12, 12]]);
  expect(of(2)).toEqual([[2, 2], [2, 2], [2, 2]]);
  expect(of('plain')).toEqual([[1, null], [1, null], [1, null]]);
});
it('changes one thing at a time, and works where nothing can be stored', () => {
  setLook({ background: 5 }); setLook({ motion: false });
  expect(getLook()).toEqual({ background: 5, motion: false, night: 'light' });
  setLook(DEFAULT_LOOK);
});
it('晚上自動 is dark from 18:00 to 06:00 on the phone\'s clock; the other three do not look at it (光佑 2026-11-04)', () => {
  const at = (hour: number, minute = 0) => new Date(2027, 0, 5, hour, minute), of = (night: 'auto' | 'system' | 'dark' | 'light', now: Date, phone = false) => isNight({ ...DEFAULT_LOOK, night }, now, phone);
  expect([at(17, 59), at(18), at(23), at(0), at(5, 59), at(6), at(12)].map((now) => of('auto', now, true))).toEqual([false, true, true, true, true, false, false]);
  expect([of('dark', at(12)), of('light', at(23), true), of('system', at(23)), of('system', at(12), true)]).toEqual([true, false, false, true]);
  expect(STARTED_NIGHT).toBe(false); // no phone here: day
});
it('still moves once for each start where nothing can be stored', () => { expect([firstOpenOf('2027-01-05'), firstOpenOf('2027-01-05')]).toEqual([true, true]); });
