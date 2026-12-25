import { expect, it } from 'vitest';
import { contrast, FALL_MS, MONTH_SCENES, MOTES, monthSceneScript, sceneStrokes, TOP } from '../../src/ui/watercolor/monthScene';

it('has a scene of its own for each of the twelve months, small enough to hand to the page', () => {
  const scripts = MONTH_SCENES.map((_, index) => monthSceneScript(index + 1, 99, true));
  expect([scripts.length, new Set(scripts).size, new Set(MONTH_SCENES.map((scene) => scene.kind)).size]).toEqual([12, 12, 12]);
  expect(Math.max(...scripts.map((script) => script.length))).toBeLessThan(80_000);
  expect(scripts.filter((script) => /NaN|undefined/.test(script))).toEqual([]);
  scripts.forEach((script) => expect(() => new Function(script)).not.toThrow());
});
it('costs the processor little: place and opacity only, once, never while narration plays or motion is reduced', () => {
  const script = monthSceneScript(2, 99, true), frames = [...script.matchAll(/@keyframes [\w-]+\{(.*?)\}\}/g)].map((one) => one[1]).join('');
  expect([...new Set([...frames.matchAll(/([a-z-]+):/g)].map((one) => one[1]))].sort()).toEqual(['opacity', 'transform']);
  expect(script).not.toMatch(/infinite|requestAnimationFrame|setInterval/);
  expect(script).toContain('html[data-qingmu-playing-verse] #qingmu-scene>b{display:none}');
  expect(script).toContain('@media (prefers-reduced-motion:reduce){#qingmu-scene>b{display:none}}');
  expect([MOTES <= 16, (MOTES - 1) * 330 + 7000 <= FALL_MS]).toEqual([true, true]);
  expect(monthSceneScript(2, 99, false)).toContain('if (!false) return;');
});
it('keeps the verse numbers readable over every stroke of every month', () => {
  const worst = MONTH_SCENES.map((scene) => Math.min(...sceneStrokes(TOP, scene, 1).map((stroke) => contrast(stroke.fill, stroke.opacity, scene.sky))));
  expect(worst.filter((value) => value < 5.3)).toEqual([]);
});
