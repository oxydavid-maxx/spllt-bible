import { describe, expect, it } from 'vitest';
import { MONTH_PALETTES, nightPalette, taipeiMonth } from '../../src/ui/monthPalette';
import { colorsFor, theme } from '../../src/ui/Theme';

const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (one: string, two: string) => { const [a, b] = [light(one), light(two)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05); };

describe('the month’s colours (光佑 2026-12-24)', () => {
  it.each(MONTH_PALETTES.map((palette, index) => [index + 1, palette] as const))('month %i: everything that is read is 7:1, buttons 5:1, edges 3:1', (_month, palette) => {
    for (const paper of ['#FFFFFF', palette.background, palette.surfaceMuted, palette.primarySoft]) {
      expect(contrast(theme.colors.ink, paper)).toBeGreaterThanOrEqual(7);
      expect(contrast(palette.primaryText, paper)).toBeGreaterThanOrEqual(7);
    }
    for (const paper of ['#FFFFFF', palette.background, palette.surfaceMuted]) expect(contrast(theme.colors.muted, paper)).toBeGreaterThanOrEqual(7);
    expect(contrast('#FFFFFF', palette.primary)).toBeGreaterThanOrEqual(5);
    expect(contrast(theme.colors.goldOnPrimary, palette.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.borderStrong, palette.background)).toBeGreaterThanOrEqual(3);
  });
  it.each(MONTH_PALETTES.map((palette, index) => [index + 1, palette] as const))('month %i by night: read at 7:1, white words on a fill 4.5:1, edges 3:1', (_month, day) => {
    const night = colorsFor(day, nightPalette(day), true);
    for (const paper of [night.background, night.surface, night.surfaceMuted]) {
      for (const words of [night.ink, night.muted, night.primaryText]) expect(contrast(words, paper)).toBeGreaterThanOrEqual(7);
      for (const words of [night.accent, night.danger, night.goldText, night.primary]) expect(contrast(words, paper)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(night.borderStrong, paper)).toBeGreaterThanOrEqual(3);
    }
    for (const words of [night.ink, night.primaryText]) expect(contrast(words, night.primarySoft)).toBeGreaterThanOrEqual(7);
    for (const fill of [night.primaryFill, night.primaryDeepFill, night.inkFill, night.dangerFill]) expect(contrast(night.white, fill)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(night.accent, night.accentSoft)).toBeGreaterThanOrEqual(4.5);
    for (const words of [night.ink, night.muted, night.primaryText]) expect(contrast(words, night.readAlong)).toBeGreaterThanOrEqual(4.5);
    expect(new Set([night.surfaceMuted, night.primarySoft, night.bar, night.primaryFill]).size).toBe(4); // 少 to 多 on 小組's calendar
  });
  it('turns at midnight in Taipei', () => {
    expect([taipeiMonth(new Date('2026-12-31T15:59:59Z')), taipeiMonth(new Date('2026-12-31T16:00:00Z'))]).toEqual([12, 1]);
    expect(MONTH_PALETTES).toHaveLength(12);
  });
});
