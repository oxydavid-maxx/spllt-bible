import { expect, it } from 'vitest';
import { FALL_MS, fallScript, MOTES } from '../../src/ui/watercolor/fall';
import { contrast, MONTH_SCENES, monthSceneScript, NIGHT_VERSE_NUMBER, nightSky, sceneStrokes, TOP } from '../../src/ui/watercolor/monthScene';

it('has a scene of its own for each of the twelve months, small enough to hand to the page', () => {
  const scripts = MONTH_SCENES.map((_, index) => monthSceneScript(index + 1, 99, true));
  expect([scripts.length, new Set(scripts).size, new Set(MONTH_SCENES.map((scene) => scene.kind)).size]).toEqual([12, 12, 12]);
  expect(Math.max(...scripts.map((script) => script.length))).toBeLessThan(80_000);
  expect(scripts.filter((script) => /NaN|undefined/.test(script))).toEqual([]);
  scripts.forEach((script) => expect(() => new Function(script)).not.toThrow());
});
type Piece = { style: Record<string, string>; frames: Array<Record<string, unknown>>; timing: { duration: number; delay: number } };
function played(month: number): Piece[] {
  const { mote, colours } = MONTH_SCENES[month - 1], pieces: Piece[] = [];
  const createElement = () => { const piece = { style: {}, animate(frames: Piece['frames'], timing: Piece['timing']) { Object.assign(piece, { frames, timing }); } } as unknown as Piece; return piece; };
  new Function('window', 'document', 'scene', 'setTimeout', fallScript(mote, colours, 99))({ innerWidth: 390 }, { createElement }, { appendChild: (piece: Piece) => pieces.push(piece) }, () => undefined);
  return pieces;
}
it('costs the processor little: place and opacity only, never while narration plays or motion is reduced', () => {
  const script = monthSceneScript(2, 99, true);
  expect(script).not.toMatch(/infinite|iterations|requestAnimationFrame|setInterval/);
  expect(script).toContain('html[data-qingmu-playing-verse] #qingmu-scene>b{display:none}');
  expect(script).toContain("matchMedia('(prefers-reduced-motion:reduce)').matches) return;");
  expect(monthSceneScript(2, 99, false)).toContain('if (!false) return;');
  expect(Math.max(...Object.values(MOTES))).toBeLessThanOrEqual(26);
});
it('is over within five seconds, and no two pieces go the same way (光佑 2026-12-25「這個飄動看起來很假」)', () => {
  MONTH_SCENES.forEach((scene, index) => {
    const pieces = played(index + 1);
    expect(pieces).toHaveLength(MOTES[scene.mote]);
    for (const { frames, timing } of pieces) {
      expect(timing.delay + timing.duration).toBeLessThanOrEqual(FALL_MS);
      expect([...new Set(frames.flatMap(Object.keys))].sort()).toEqual(['opacity', 'transform']);
      expect([Number(frames[0].opacity), Number(frames.at(-1)!.opacity)].every((value) => Math.abs(value) < 0.01)).toBe(true);
      expect(JSON.stringify(frames)).not.toMatch(/NaN|null|undefined/);
    }
    expect(new Set(pieces.map(({ frames }) => frames[2].transform)).size).toBe(pieces.length);
    expect(new Set(pieces.map(({ timing }) => timing.duration)).size).toBeGreaterThan(1);
  });
});
it('keeps the verse numbers readable over every stroke of every month', () => {
  const worst = MONTH_SCENES.map((scene) => Math.min(...sceneStrokes(TOP, scene, 1).map((stroke) => contrast(stroke.fill, stroke.opacity, scene.sky))));
  expect(worst.filter((value) => value < 5.3)).toEqual([]);
});
it('keeps the words readable by night too, over every stroke of every month, on a page that is really dark', () => {
  const worst = MONTH_SCENES.map((scene, index) => Math.min(...sceneStrokes(TOP, scene, 1, nightSky(index + 1)).map((stroke) => contrast(stroke.fill, stroke.opacity, nightSky(index + 1), NIGHT_VERSE_NUMBER))));
  expect(worst.filter((value) => value < 5.3)).toEqual([]);
  expect(monthSceneScript(2, 99, false, '', true)).toContain('#121212 38%,#121212 72%');
  expect(monthSceneScript(2, 99, false, '', true)).not.toContain('#fff 38%');
});
