/**
 * What moves as the day's reading opens (光佑 2026-12-25: 「這個飄動看起來很假」). It looked false because twelve pieces of one size
 * ran down one line at one speed. Now each works out a way of its own: a petal lets go of the bough, gathers speed, swings and
 * turns over, near ones larger and faster than far ones; mist rises, rain is quick, stars come and go where they are.
 * All of it is worked out once; after that only place and opacity change, which the page's compositor does without a script.
 */
export type Mote = 'petal' | 'leaf' | 'maple' | 'fan' | 'star' | 'glint' | 'mist' | 'rain';
/** Everything is over by then (WCAG 2.2.2: what moves by itself for more than five seconds needs a way to stop it). */
export const FALL_MS = 5_000;
export const MOTES: Record<Mote, number> = { petal: 9, leaf: 8, maple: 8, fan: 8, star: 16, glint: 16, mist: 16, rain: 26 };
const WAY: Record<Mote, 'fall' | 'shine' | 'rise' | 'rain'> = { petal: 'fall', leaf: 'fall', maple: 'fall', fan: 'fall', star: 'shine', glint: 'shine', mist: 'rise', rain: 'rain' };
const SIZE: Record<Mote, number> = { petal: 15, leaf: 19, maple: 21, fan: 19, star: 25, glint: 22, mist: 17, rain: 30 };

const svg = (body: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${body}</svg>`)}")`;
const across = (from: string, to: string) => `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`;
const glow = (middle: string, colour: string) => svg(`<defs><radialGradient id="g"><stop offset="0" stop-color="${middle}"/><stop offset=".16" stop-color="${colour}"/><stop offset=".4" stop-color="${colour}" stop-opacity=".4"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient></defs><circle cx="20" cy="20" r="20" fill="url(#g)"/>`);
/** The line down a petal's middle and one each side. */
export const PETAL_VEINS = 'M20 35Q19 24 20 13M20 34Q14 25 12 17M20 34Q26 25 28 17';
export const PETALS = ['M20 37C11 34 4 25 5 15C6 7 14 3 19 6Q20 7 21 6C27 3 35 8 35 16C35 26 28 34 20 37Z', 'M20 37C13 35 7 27 7 18C7 9 13 4 20 4C28 4 34 10 33 19C32 28 27 35 20 37Z'];
const LEAVES: Record<'leaf' | 'maple' | 'fan', [outline: string, veins: string]> = {
  leaf: ['M20 38C10 30 9 14 20 2C31 14 30 30 20 38Z', 'M20 38L20 5M20 26L14 19M20 26L26 19M20 17L16 12M20 17L24 12'],
  maple: ['M20 38L20.6 29C25 31 28 31 31 30L29.5 26.5L37 21L34.5 19.5L36 13L30.5 14L29 11L24.5 16.5L26 7L23 8.5L20 2L17 8.5L14 7L15.5 16.5L11 11L9.5 14L4 13L5.5 19.5L3 21L10.5 26.5L9 30C12 31 15 31 19.4 29Z', 'M20 30L20 9M20 28L8 20M20 28L32 20M20 28L12 14M20 28L28 14'],
  fan: ['M19.4 38L19.2 27C12 25 5 19 3 11C8 6 14 5 19 8L20 13L21 8C26 5 32 6 37 11C35 19 28 25 20.8 27L20.6 38Z', 'M20 27L10 11M20 27L15 9M20 27L25 9M20 27L30 11'],
};
/** One small picture for each colour. */
export function motePictures(mote: Mote, colours: readonly [string, string]): string[] {
  if (mote === 'petal') return PETALS.map((d, i) => svg(`${across(colours[1 - i], colours[i])}<path d="${d}" fill="url(#g)"/><path d="${PETAL_VEINS}" stroke="#fff" stroke-width=".8" fill="none" opacity=".5"/>`));
  if (mote === 'leaf' || mote === 'maple' || mote === 'fan') return [0, 1].map((i) => svg(`${across(colours[i], colours[1 - i])}<path d="${LEAVES[mote][0]}" fill="url(#g)"/><path d="${LEAVES[mote][1]}" stroke="#fff" stroke-width=".8" fill="none" opacity=".45"/>`));
  if (mote === 'star') return colours.map((colour) => glow('#fff8dc', colour));
  if (mote === 'glint') return colours.map((colour) => glow('#ffffff', colour));
  if (mote === 'mist') return colours.map((colour) => glow(colour, colour));
  return [svg(`<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colours[1]}" stop-opacity="0"/><stop offset="1" stop-color="${colours[0]}"/></linearGradient></defs><path d="M19.3 1L20.7 1L21.5 37Q20 40 18.5 37Z" fill="url(#g)"/>`)];
}

/** Runs in the reader's page, where `scene` is the picture behind the words. `top`: where the app's own bar ends. */
export const fallScript = (mote: Mote, colours: readonly [string, string], top: number): string => `
  var pictures = ${JSON.stringify(motePictures(mote, colours))}, way = '${WAY[mote]}', wide = (window.innerWidth || 390) / 390, R = function (from, to) { return from + (to - from) * Math.random(); };
  var move = function (x, y, more) { return 'perspective(700px) translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)' + (more || ''); };
  for (var k = 0; k < ${MOTES[mote]}; k++) {
    var near = [0.62, 0.62, 0.8, 0.8, 0.8, 1, 1, 1.3, 1.7][k % 9], size = ${SIZE[mote]} * near * R(0.88, 1.12), piece = document.createElement('b'), frames = [], life, wait, i, p, t;
    piece.style.cssText = 'width:' + size.toFixed(1) + 'px;height:' + size.toFixed(1) + 'px';
    piece.style.backgroundImage = pictures[k % pictures.length];
    scene.appendChild(piece);
    if (way === 'shine' || way === 'rise') {
      var rises = way === 'rise', sx = R(14, 370) * wide, sy = ${top} + (rises ? R(80, 470) : R(24, 330)), up = rises ? R(26, 70) : 0, sway = rises ? R(8, 20) : 0, beat = R(1.1, 1.9);
      life = rises ? R(3000, 3900) : R(1100, 2100); wait = rises ? R(0, 1000) : R(0, 2800);
      for (i = 0; i <= 16; i++) { p = i / 16; t = Math.sin(Math.PI * p); frames.push({ opacity: Math.pow(t, 1.4) * (near < 0.7 ? 0.7 : 0.95), transform: move(sx + sway * Math.sin(beat * p * life / 1000), sy - up * p, ' scale(' + (0.55 + 0.45 * t).toFixed(2) + ')') }); }
    } else if (way === 'rain') {
      var rx = R(20, 400) * wide, ry = ${top} + R(4, 200), run = R(210, 330);
      life = R(560, 820) / (0.7 + 0.3 * near); wait = R(0, 3900);
      for (i = 0; i <= 4; i++) { p = i / 4; frames.push({ opacity: (i === 0 || i === 4 ? 0 : 0.7) * Math.min(1, near), transform: move(rx - run * 0.14 * p, ry + run * p, ' rotate(8deg)') }); }
    } else {
      var x = R(120, 372) * wide, y = ${top} + R(38, 124), speed = 122 * (0.72 + 0.32 * near) * R(0.88, 1.14), swing = R(11, 26) * (0.7 + 0.4 * near), pace = R(2.1, 3.3), phase = R(0, 6.28), drift = R(-46, -14), spin = R(150, 330) * (k % 2 ? 1 : -1), tilt = R(20, 65), yaw = R(0, 360);
      life = R(2900, 3450); wait = k < 3 ? R(0, 250) : R(250, 1500);
      for (i = 0; i <= 36; i++) {
        p = i / 36; t = p * life / 1000;
        var free = Math.min(1, t / 0.55), fallen = t - 0.35 * (1 - Math.exp(-t / 0.35)), angle = pace * t + phase, wind = 26 * Math.exp(-Math.pow(wait / 1000 + t - 2.1, 2) / 0.5);
        frames.push({ opacity: Math.min(1, p / 0.05) * (p > 0.72 ? (1 - p) / 0.28 : 1) * (near < 0.7 ? 0.6 : near > 1.5 ? 0.6 : 0.92),
          transform: move(x + drift * fallen - wind * t / 2 + free * swing * (Math.sin(angle) - Math.sin(phase)), y + speed * fallen - free * swing * 0.42 * (Math.cos(2 * angle) - Math.cos(2 * phase)), ' rotateZ(' + (30 * Math.cos(angle) * free + yaw).toFixed(1) + 'deg) rotateX(' + (tilt + spin * fallen).toFixed(1) + 'deg)') });
      }
    }
    piece.animate(frames, { duration: life, delay: wait, fill: 'both' });
  }
  setTimeout(function () { scene.querySelectorAll('b').forEach(function (one) { one.remove(); }); }, ${FALL_MS});`;
