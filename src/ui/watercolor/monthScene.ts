import { bough, type Slot } from './bough';

/**
 * The month's picture behind the scripture (光佑 2026-12-25: 「2 月跟 12 月感覺畫面沒什麼變化……要省 CPU」). It lives in the
 * reader's own page: two boughs laid behind the words, drawn once and then still. What falls does so once, the first time
 * the reader opens that day; only its place and opacity change, so the page's compositor moves it and no script
 * runs. It goes away by itself, at once when a narrated verse is lit, and never comes when
 * the phone asks for less motion, is an old Android one (four cores or fewer, or 3 GB or less) or is at a fifth of its battery.
 */
type Mote = 'petal' | 'leaf' | 'star' | 'rain' | 'grain';
interface Scene { kind: number; leaves: number; fruits: number; mote: Mote; colours: readonly [string, string]; sky: string }
/** One a month, in the words of monthPalette.ts. `kind`: treeKinds.ts. */
export const MONTH_SCENES: readonly Scene[] = [
  { kind: 1, leaves: 60, fruits: 0, mote: 'grain', colours: ['#B9C8D2', '#D5DFE5'], sky: '#E6EDF1' },
  { kind: 3, leaves: 45, fruits: 45, mote: 'petal', colours: ['#F0B3BF', '#E28C9C'], sky: '#FBE9EE' },
  { kind: 4, leaves: 45, fruits: 45, mote: 'petal', colours: ['#F6D3DB', '#F9E3B8'], sky: '#FCF0DC' },
  { kind: 8, leaves: 70, fruits: 0, mote: 'rain', colours: ['#A9C6BC', '#C3D8D0'], sky: '#E4EFEA' },
  { kind: 20, leaves: 75, fruits: 0, mote: 'leaf', colours: ['#A9C67F', '#8FAE68'], sky: '#E8F3DF' },
  { kind: 17, leaves: 75, fruits: 10, mote: 'grain', colours: ['#A7CDD4', '#CBE2E6'], sky: '#DFF0F2' },
  { kind: 18, leaves: 45, fruits: 8, mote: 'leaf', colours: ['#A3BC78', '#B9CB8C'], sky: '#E1ECF6' },
  { kind: 2, leaves: 45, fruits: 0, mote: 'star', colours: ['#E9C46A', '#F2DC9B'], sky: '#E0E1F1' },
  { kind: 23, leaves: 60, fruits: 40, mote: 'grain', colours: ['#EFAF3A', '#F5C660'], sky: '#F8EED4' },
  { kind: 21, leaves: 60, fruits: 0, mote: 'leaf', colours: ['#D9803F', '#C9573B'], sky: '#FAE7DA' },
  { kind: 22, leaves: 60, fruits: 0, mote: 'leaf', colours: ['#E7BE45', '#DDA93A'], sky: '#F2E6EF' },
  { kind: 0, leaves: 50, fruits: 14, mote: 'star', colours: ['#E9B949', '#F2D48A'], sky: '#DCE5F5' },
];
export const sceneOf = (month: number): Scene => MONTH_SCENES[(month - 1) % 12];

export const TOP: Slot = { x: 404, y: 70, angle: 164, size: 1.08 }, LOW: Slot = { x: -10, y: 250, angle: -36, size: 0.8 };
/** The verse numbers, a little darker than the SDK's own grey, so that the picture can have some colour behind them. */
export const VERSE_NUMBER = '#45433F';
const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const light = (colour: number[]) => colour.map((value) => value / 255).reduce((sum, value, index) => sum + (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][index], 0);
/** How clearly a verse number stands out on this colour laid over the sky (WCAG contrast). */
export const contrast = (fill: string, opacity: number, sky: string) => (light(rgb(fill).map((value, index) => value * opacity + rgb(sky)[index] * (1 - opacity))) + 0.05) / (light(rgb(VERSE_NUMBER)) + 0.05);
/** Every stroke at half strength, and fainter where a number would not be read over it: 5.5, because strokes also cross. */
export const sceneStrokes = (slot: Slot, scene: Scene, part: number) => bough(slot, Math.round(scene.leaves * part), Math.round(scene.fruits * part), scene.kind).map((stroke) => {
  let opacity = stroke.opacity * 0.5;
  while (opacity > 0.02 && contrast(stroke.fill, opacity, scene.sky) < 5.5) opacity -= 0.02;
  return { ...stroke, opacity: Math.round(opacity * 100) / 100 };
});
const drawing = (slot: Slot, scene: Scene, height: number, part: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 ${height}">${sceneStrokes(slot, scene, part).map((stroke) => `<path d="${stroke.d}" fill="${stroke.fill}" fill-opacity="${stroke.opacity}"/>`).join('')}</svg>`;
const uri = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const SHAPES: Record<Mote, (fill: string) => string> = {
  petal: (fill) => `<ellipse cx="10" cy="10" rx="6" ry="5" fill="${fill}"/>`,
  leaf: (fill) => `<path d="M1 10Q10 2 19 10Q10 18 1 10Z" fill="${fill}"/>`,
  star: (fill) => `<path d="M10 0L12 8 20 10 12 12 10 20 8 12 0 10 8 8Z" fill="${fill}"/>`,
  rain: (fill) => `<path d="M10 1Q14 11 10 15Q6 11 10 1Z" fill="${fill}"/>`,
  grain: (fill) => `<circle cx="10" cy="10" r="4" fill="${fill}"/>`,
};
export const MOTES = 12, FALL_MS = 11_000;

/** The script the reader's page runs. `insetTop`: how far the app's own bar covers it. */
export function monthSceneScript(month: number, insetTop: number, falling: boolean, today = ''): string {
  const scene = sceneOf(month), star = scene.mote === 'star', shape = (fill: string) => uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">${SHAPES[scene.mote](fill)}</svg>`);
  const css = `html,body,[data-yv-sdk]:has(> main),html [data-yv-sdk] > main{background-color:transparent !important}`
    + `[data-slot=yv-bible-renderer] .yv-vlbl{color:${VERSE_NUMBER}}`
    + `#qingmu-scene{position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;contain:strict;background:linear-gradient(${scene.sky},#fff 38%,#fff 72%,${scene.sky})}`
    + `#qingmu-scene>i{position:absolute;left:0;right:0;background-repeat:no-repeat;background-size:100% auto}`
    + `#qingmu-scene>.top{top:${Math.max(0, insetTop - 34)}px;aspect-ratio:390/200;background-image:${uri(drawing(TOP, scene, 200, 1))}}`
    + `#qingmu-scene>.low{bottom:0;aspect-ratio:390/250;background-image:${uri(drawing(LOW, scene, 250, 0.7))}}`
    + `#qingmu-scene>b{position:absolute;top:0;width:14px;height:14px;opacity:0;background-size:contain;background-image:${shape(scene.colours[0])};will-change:transform,opacity;animation:${star ? 'qingmu-shine' : 'qingmu-fall'} 7s linear 1 both}`
    + `#qingmu-scene>b:nth-of-type(3n){background-image:${shape(scene.colours[1])}}`
    + '@keyframes qingmu-fall{0%{opacity:0;transform:translate3d(0,-20px,0)}8%{opacity:.85}50%{transform:translate3d(14px,45vh,0) rotate(160deg)}85%{opacity:.7}100%{opacity:0;transform:translate3d(-10px,88vh,0) rotate(300deg)}}'
    + '@keyframes qingmu-shine{0%,100%{opacity:0;transform:scale(.5)}25%{opacity:.9;transform:scale(1)}50%{opacity:.25;transform:scale(.7)}75%{opacity:.8;transform:scale(1)}}'
    + 'html[data-qingmu-playing-verse] #qingmu-scene>b{display:none}@media (prefers-reduced-motion:reduce){#qingmu-scene>b{display:none}}';
  return `
(function () { try {
  if (window.__qingmuScene || !document.body) return;
  window.__qingmuScene = true;
  var style = document.createElement('style');
  style.textContent = ${JSON.stringify(css)};
  document.head.appendChild(style);
  var scene = document.createElement('div');
  scene.id = 'qingmu-scene';
  scene.setAttribute('aria-hidden', 'true');
  scene.innerHTML = '<i class="top"></i><i class="low"></i>';
  document.body.appendChild(scene);
  if (!${falling}) return;
  // An iPhone always says four cores, however new it is (WebKit NavigatorBase.cpp), so only Android is asked.
  if (/Android/.test(navigator.userAgent) && (navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 3)) return;
  try {
    if (localStorage.getItem('qingmu-fall') === ${JSON.stringify(today)}) return;
    localStorage.setItem('qingmu-fall', ${JSON.stringify(today)});
  } catch (error) { /* no storage: once each time the app starts */ }
  function fall() {
  for (var k = 0; k < ${MOTES}; k++) {
    var mote = document.createElement('b');
    mote.style.left = (4 + (k * 37) % 92) + '%';
    if (${star}) mote.style.top = (6 + (k * 23) % 44) + '%';
    mote.style.animationDelay = (k * 330) + 'ms';
    scene.appendChild(mote);
  }
  setTimeout(function () { scene.querySelectorAll('b').forEach(function (mote) { mote.remove(); }); }, ${FALL_MS});
  }
  if (!navigator.getBattery) { fall(); return; }
  navigator.getBattery().then(function (battery) { if (battery.charging || battery.level > 0.2) fall(); }, fall);
} catch (error) { /* a picture never stops the reader */ } })();
true;
`;
}
let fell = false;
/** True once after each start of the app. */
export function firstFall(): boolean { const now = !fell; fell = true; return now; }
