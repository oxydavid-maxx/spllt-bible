/**
 * Twenty-seven kinds of tree, one for each small group (光佑 2026-12-24: 「27 組各一種」、「1 都用」). One set of places
 * (watercolorArt.json) serves them all: a kind is only its leaf, its fruit or flower, and their colours.
 */
export type LeafShape = 'oval' | 'thin' | 'needle' | 'scale' | 'maple' | 'fan' | 'lobed';
export type FruitShape = 'round' | 'crowned' | 'pear' | 'oval' | 'flat' | 'cluster' | 'cone' | 'flower' | 'tiny' | 'cup' | 'hang' | 'wing';
export interface TreeKind { name: string; leaf: LeafShape; leaves: readonly string[]; fruit: FruitShape; fruits: readonly string[]; /** How it stands: round, in tiers, or a narrow flame. */ shape: 'round' | 'fir' | 'cypress' }
const GREEN = ['#7C9A6E', '#93AC7B', '#5F8468'], DARK = ['#4F7D5B', '#64906A', '#3F6B55'], LIGHT = ['#A3BC78', '#B9CB8C', '#8FAE68'];
const kind = (name: string, leaf: LeafShape, leaves: readonly string[], fruit: FruitShape, fruits: readonly string[], shape: TreeKind['shape'] = 'round'): TreeKind => ({ name, leaf, leaves, fruit, fruits, shape });
export const TREE_KINDS: readonly TreeKind[] = [
  kind('松', 'needle', ['#4F7F62', '#6E9A78', '#3F6B55'], 'cone', ['#9A7350'], 'fir'),
  kind('柏', 'scale', ['#5E8C72', '#7FA58A', '#4B765F'], 'cone', ['#8FA3A8'], 'cypress'),
  kind('香柏樹', 'needle', ['#6F9A94', '#8FB3AC', '#557F7B'], 'cone', ['#B08A5E'], 'fir'),
  kind('梅', 'oval', LIGHT, 'flower', ['#E28C9C', '#EBA9B4']),
  kind('櫻', 'oval', ['#B7C48F', '#C98F7F'], 'flower', ['#F4C3CF', '#F9DAE1']),
  kind('杏', 'oval', LIGHT, 'round', ['#F0A64B', '#EDB765']),
  kind('桃', 'thin', GREEN, 'round', ['#EE9C8B', '#F2B49B']),
  kind('李', 'oval', ['#8A6F7E', '#7B8F68'], 'round', ['#6E4A7E', '#8A5E92']),
  kind('梨', 'oval', GREEN, 'pear', ['#D3C566', '#C5BE5A']),
  kind('蘋果', 'oval', GREEN, 'round', ['#C8433B', '#DB6A52']),
  kind('柿', 'oval', ['#C97B45', '#A9894B', '#D79A55'], 'flat', ['#E9812F', '#EF9A44']),
  kind('橘', 'oval', DARK, 'round', ['#F0912B', '#F4A544']),
  kind('檸檬', 'oval', LIGHT, 'oval', ['#EFD24A', '#F4DF72']),
  kind('枇杷', 'thin', DARK, 'cluster', ['#F0B045', '#E99F38']),
  kind('荔枝', 'thin', DARK, 'cluster', ['#C24B57', '#D56A6C']),
  kind('石榴', 'thin', GREEN, 'crowned', ['#C8402F', '#D65A44']),
  kind('無花果', 'lobed', GREEN, 'pear', ['#7B5474', '#94688A']),
  kind('橄欖', 'thin', ['#A3AE8B', '#8B9A78', '#BBC4A3'], 'oval', ['#6B7A3E', '#4F5B34']),
  kind('葡萄', 'lobed', LIGHT, 'hang', ['#6F4C86', '#8661A0']),
  kind('桑', 'lobed', DARK, 'cluster', ['#4E3350', '#743F5E']),
  kind('核桃', 'oval', LIGHT, 'round', ['#8FA35A', '#A7B56E']),
  kind('楓', 'maple', ['#C9573B', '#D9803F', '#B8452F'], 'wing', ['#B98A52']),
  kind('銀杏', 'fan', ['#E7BE45', '#DDA93A', '#F0D06B'], 'round', ['#E8D2A0']),
  kind('桂花', 'oval', DARK, 'tiny', ['#EFAF3A', '#F5C660']),
  kind('山茶', 'oval', ['#3F6F50', '#5C8A64'], 'flower', ['#C8414B', '#D65F64']),
  kind('玉蘭', 'oval', LIGHT, 'cup', ['#F3E3E4', '#FFFFFF']),
  kind('紫藤', 'thin', LIGHT, 'hang', ['#A48CC8', '#BBA7DA']),
];
/** What someone without a small group has: an apple tree. */
export const PLAIN_KIND = 9;
export const kindAt = (index: number | null | undefined): TreeKind => TREE_KINDS[index == null || index < 0 ? PLAIN_KIND : index % TREE_KINDS.length];

const n1 = (value: number) => Math.round(value * 10) / 10;
export const disc = (x: number, y: number, r: number) => `M${n1(x - r)} ${n1(y)}a${n1(r)} ${n1(r)} 0 1 0 ${n1(2 * r)} 0a${n1(r)} ${n1(r)} 0 1 0 ${n1(-2 * r)} 0Z`;
/** A shape one unit long, pointing right: numbers are x y pairs. */
const NEEDLE = [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75].map((turn) => { const [c, s] = [Math.cos(turn), Math.sin(turn)]; return `M${-0.05 * s} ${0.05 * c}L${1.15 * c} ${1.15 * s} ${0.05 * s} ${-0.05 * c}Z`; }).join('');
const LEAVES: Record<Exclude<LeafShape, 'scale'>, string> = {
  oval: 'M0 0C.25 -.34 .75 -.3 1 0C.7 .24 .25 .28 0 0Z',
  thin: 'M0 0C.4 -.16 1 -.12 1.35 0C1 .12 .4 .14 0 0Z',
  needle: NEEDLE,
  maple: 'M0 0L.27 -.09 .36 -.55 .64 -.27 1.18 0 .64 .27 .36 .55 .27 .09ZM.18 0L.73 -.64 .55 -.09ZM.18 0L.73 .64 .55 .09Z',
  fan: 'M0 0L.4 0C.5 -.4 .8 -.7 1.1 -.7C1 -.4 1.1 -.1 .95 0C1.1 .1 1 .4 1.1 .7C.8 .7 .5 .4 .4 0Z',
  lobed: 'M0 0C.22 -.33 .11 -.67 .44 -.78C.67 -.78 .67 -.44 .78 -.33C1 -.44 1.33 -.33 1.33 0C1.33 .33 1 .44 .78 .33C.67 .44 .67 .78 .44 .78C.11 .67 .22 .33 0 0Z',
};
const parsed = Object.fromEntries(Object.entries(LEAVES).map(([name, d]) => [name, (d.match(/[MLCZ]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map((part) => /[MLCZ]/.test(part) ? part : Number(part))])) as Record<string, Array<string | number>>;
/** A leaf at x y, `turn` in degrees, `length` long. */
export function leafPath(shape: LeafShape, x: number, y: number, turn: number, length: number): string {
  const c = Math.cos(turn * Math.PI / 180) * length, s = Math.sin(turn * Math.PI / 180) * length;
  if (shape === 'scale') return [0, 1, 2, 3, 4].map((k) => disc(x + c * 0.24 * k - s * (k % 2 - 0.5) * 0.22, y + s * 0.24 * k + c * (k % 2 - 0.5) * 0.22, length * (0.2 - 0.02 * k))).join('');
  let out = '', first = 0, waiting = false;
  for (const part of parsed[shape]) {
    if (typeof part === 'string') { out += part; continue; }
    if (!waiting) { first = part; waiting = true; continue; }
    waiting = false;
    out += `${/[MLC]$/.test(out) ? '' : ' '}${n1(x + first * c - part * s)} ${n1(y + first * s + part * c)}`;
  }
  return out;
}

const oval = (x: number, y: number, a: number, b: number) => `M${n1(x - a)} ${n1(y)}a${n1(a)} ${n1(b)} 0 1 0 ${n1(2 * a)} 0a${n1(a)} ${n1(b)} 0 1 0 ${n1(-2 * a)} 0Z`;
const at = (x: number, y: number, r: number, d: string) => d.replace(/(-?\d*\.?\d+) (-?\d*\.?\d+)/g, (_, px: string, py: string) => `${n1(x + Number(px) * r)} ${n1(y + Number(py) * r)}`);
const discs = (x: number, y: number, r: number, spots: ReadonlyArray<readonly [number, number, number]>) => spots.map(([dx, dy, size]) => disc(x + dx * r, y + dy * r, size * r)).join('');
const PETALS = [0, 1, 2, 3, 4].map((k) => [0.8 * Math.cos(k * 1.257 - 1.57), 0.8 * Math.sin(k * 1.257 - 1.57), 0.62] as const);
const CLUSTER = [[-0.62, -0.37, 0.44], [0, -0.43, 0.44], [0.62, -0.37, 0.44], [-0.31, 0.19, 0.44], [0.31, 0.19, 0.44], [0, 0.74, 0.44]] as const;
const HANG = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => [(k % 3 - 1) * (0.55 - 0.07 * k), -1 + k * 0.42, 0.46 - 0.035 * k] as const);
const TINY = [[-0.8, -0.5, 0.33], [0.1, -0.9, 0.33], [0.8, -0.3, 0.33], [-0.3, 0.1, 0.33], [0.5, 0.5, 0.33], [-0.7, 0.8, 0.33], [0.1, 1, 0.33]] as const;
/** Its body, what is drawn over it in one other colour, and whether light catches it. */
export function fruitPath(shape: FruitShape, x: number, y: number, r: number): string {
  switch (shape) {
    case 'round': return disc(x, y, r);
    case 'crowned': return disc(x, y, r) + at(x, y, r, 'M-.4 .85L-.3 1.45 0 1.1 .3 1.45 .4 .85Z');
    case 'pear': return at(x, y, r, 'M0 -1.5C.7 -1.2 .5 -.4 1 .3C1 1.4 -1 1.4 -1 .3C-.5 -.4 -.7 -1.2 0 -1.5Z');
    case 'oval': return oval(x, y, r * 0.72, r);
    case 'flat': return oval(x, y, r * 1.15, r * 0.88);
    case 'cluster': return discs(x, y, r, CLUSTER);
    case 'cone': return at(x, y, r, 'M0 -1.3C1.2 -.6 .9 1 0 1.4C-.9 1 -1.2 -.6 0 -1.3Z');
    case 'flower': return discs(x, y, r, PETALS);
    case 'tiny': return discs(x, y, r, TINY);
    case 'cup': return at(x, y, r, 'M0 1C-1.9 .7 -1.7 -.6 -1.3 -1C-.8 -.7 -.6 -.4 -.5 -.2C-.6 -.8 -.3 -1.3 0 -1.6C.3 -1.3 .6 -.8 .5 -.2C.6 -.4 .8 -.7 1.3 -1C1.7 -.6 1.9 .7 0 1Z');
    case 'hang': return discs(x, y, r, HANG);
    case 'wing': return at(x, y, r, 'M0 0C-1 -.3 -1.7 .4 -1.8 1.3C-1 1.3 -.3 .8 0 0ZM0 0C1 -.3 1.7 .4 1.8 1.3C1 1.3 .3 .8 0 0Z');
  }
}
export const OVER: Partial<Record<FruitShape, { fill: string; d: (x: number, y: number, r: number) => string }>> = {
  flower: { fill: '#E9B949', d: (x, y, r) => disc(x, y, r * 0.36) },
  flat: { fill: '#7C8F55', d: (x, y, r) => at(x, y, r, 'M-.7 -.75C-.3 -.3 .3 -.3 .7 -.75C.3 -1 -.3 -1 -.7 -.75Z') },
  cone: { fill: '#5F4632', d: (x, y, r) => [-0.5, 0, 0.5].map((k) => at(x, y, r, `M-.75 ${k}C-.3 ${k + 0.3} .3 ${k + 0.3} .75 ${k}C.3 ${k + 0.42} -.3 ${k + 0.42} -.75 ${k}Z`)).join('') },
  cup: { fill: '#E4C9CC', d: (x, y, r) => at(x, y, r, 'M0 .9C-.5 .4 -.5 -.3 -.5 -.2C-.3 .2 -.1 .5 0 .9C.1 .5 .3 .2 .5 -.2C.5 -.3 .5 .4 0 .9Z') },
};
export const SHINES: ReadonlySet<FruitShape> = new Set(['round', 'crowned', 'pear', 'oval', 'flat']);
export const STEMS: ReadonlySet<FruitShape> = new Set(['round', 'crowned', 'pear', 'oval', 'flat', 'cluster']);
