import { bough, type Slot } from './bough';
import { mixed, MONTH_PALETTES, NIGHT_PAGE } from '../monthPalette';
import { fallScript, type Mote } from './fall';

/**
 * The month's picture behind the scripture (光佑 2026-12-25: 「2 月跟 12 月感覺畫面沒什麼變化……要省 CPU」). It lives in the
 * reader's own page: two boughs laid behind the words, drawn once and then still. What falls does so once, the first time
 * the reader opens that day; only its place and opacity change, so the page's compositor moves it and no script
 * runs. It goes away by itself, at once when a narrated verse is lit, and never comes when
 * the phone asks for less motion, is an old Android one (four cores or fewer, or 3 GB or less) or is at a fifth of its battery.
 */
interface Scene { kind: number; leaves: number; fruits: number; mote: Mote; colours: readonly [string, string]; sky: string }
/** One a month, in the words of monthPalette.ts. `kind`: treeKinds.ts. */
export const MONTH_SCENES: readonly Scene[] = [
  { kind: 1, leaves: 60, fruits: 0, mote: 'mist', colours: ['#7F9BAC', '#9DB3C1'], sky: '#E6EDF1' },
  { kind: 3, leaves: 45, fruits: 45, mote: 'petal', colours: ['#F0B3BF', '#E28C9C'], sky: '#FBE9EE' },
  { kind: 4, leaves: 45, fruits: 45, mote: 'petal', colours: ['#F6D3DB', '#F9E3B8'], sky: '#FCF0DC' },
  { kind: 8, leaves: 70, fruits: 0, mote: 'rain', colours: ['#5E8779', '#6F978A'], sky: '#E4EFEA' },
  { kind: 20, leaves: 75, fruits: 0, mote: 'leaf', colours: ['#A9C67F', '#8FAE68'], sky: '#E8F3DF' },
  { kind: 17, leaves: 75, fruits: 10, mote: 'glint', colours: ['#6FB3BF', '#8CC6CF'], sky: '#DFF0F2' },
  { kind: 18, leaves: 45, fruits: 8, mote: 'leaf', colours: ['#A3BC78', '#B9CB8C'], sky: '#E1ECF6' },
  { kind: 2, leaves: 45, fruits: 0, mote: 'star', colours: ['#D99A1E', '#E6AE36'], sky: '#E0E1F1' },
  { kind: 23, leaves: 60, fruits: 40, mote: 'mist', colours: ['#E3A02C', '#EDB548'], sky: '#F8EED4' },
  { kind: 21, leaves: 60, fruits: 0, mote: 'maple', colours: ['#D9803F', '#C9573B'], sky: '#FAE7DA' },
  { kind: 22, leaves: 60, fruits: 0, mote: 'fan', colours: ['#E7BE45', '#DDA93A'], sky: '#F2E6EF' },
  { kind: 0, leaves: 50, fruits: 14, mote: 'star', colours: ['#D99A1E', '#E6AE36'], sky: '#DCE5F5' },
];
export const sceneOf = (month: number): Scene => MONTH_SCENES[(month - 1) % 12];

export const TOP: Slot = { x: 404, y: 70, angle: 164, size: 1.08 }, LOW: Slot = { x: -10, y: 250, angle: -36, size: 0.8 };
/** The verse numbers, a little darker than the SDK's own grey, so that the picture can have some colour behind them. */
export const VERSE_NUMBER = '#45433F', NIGHT_VERSE_NUMBER = '#C9C7C2';
/** The same picture by night: the month's hue, almost gone into the dark page. */
export const nightSky = (month: number): string => mixed(MONTH_PALETTES[(month - 1) % 12].primary, NIGHT_PAGE, 0.24);
const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const light = (colour: number[]) => colour.map((value) => value / 255).reduce((sum, value, index) => sum + (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][index], 0);
/** How clearly a verse number stands out on this colour laid over the sky (WCAG contrast). */
export const contrast = (fill: string, opacity: number, sky: string, number = VERSE_NUMBER) => {
  const [one, two] = [light(rgb(fill).map((value, index) => value * opacity + rgb(sky)[index] * (1 - opacity))), light(rgb(number))];
  return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
};
/** Every stroke at half strength, and fainter where a number would not be read over it: 5.5, because strokes also cross. */
export const sceneStrokes = (slot: Slot, scene: Scene, part: number, night?: string) => bough(slot, Math.round(scene.leaves * part), Math.round(scene.fruits * part), scene.kind).map((stroke) => {
  let opacity = stroke.opacity * (night ? 0.4 : 0.5);
  while (opacity > 0.02 && contrast(stroke.fill, opacity, night ?? scene.sky, night ? NIGHT_VERSE_NUMBER : VERSE_NUMBER) < 5.5) opacity -= 0.02;
  return { ...stroke, opacity: Math.round(opacity * 100) / 100 };
});
const drawing = (slot: Slot, scene: Scene, height: number, part: number, night?: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 ${height}">${sceneStrokes(slot, scene, part, night).map((stroke) => `<path d="${stroke.d}" fill="${stroke.fill}" fill-opacity="${stroke.opacity}"/>`).join('')}</svg>`;
const uri = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
/** The script the reader's page runs. `insetTop`: how far the app's own bar covers it. */
export function monthSceneScript(month: number, insetTop: number, falling: boolean, today = '', night = false): string {
  const scene = sceneOf(month), dark = night ? nightSky(month) : undefined, sky = dark ?? scene.sky, page = night ? NIGHT_PAGE : '#fff';
  const css = `html,body,[data-yv-sdk]:has(> main),html [data-yv-sdk] > main{background-color:transparent !important}`
    + `[data-slot=yv-bible-renderer] .yv-vlbl{color:${night ? NIGHT_VERSE_NUMBER : VERSE_NUMBER}}`
    + `#qingmu-scene{position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;contain:strict;background:linear-gradient(${sky},${page} 38%,${page} 72%,${sky})}`
    + `#qingmu-scene>i{position:absolute;left:0;right:0;background-repeat:no-repeat;background-size:100% auto}`
    + `#qingmu-scene>.top{top:${Math.max(0, insetTop - 34)}px;aspect-ratio:390/200;background-image:${uri(drawing(TOP, scene, 200, 1, dark))}}`
    + `#qingmu-scene>.low{bottom:0;aspect-ratio:390/250;background-image:${uri(drawing(LOW, scene, 250, 0.7, dark))}}`
    + '#qingmu-scene>b{position:absolute;left:0;top:0;opacity:0;background:center/contain no-repeat;will-change:transform,opacity}'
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
  if (!scene.animate || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  function fall() {${fallScript(scene.mote, scene.colours, insetTop)}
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
