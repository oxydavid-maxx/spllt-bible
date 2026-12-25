import { colourMonth, STARTED_LOOK, STARTED_NIGHT } from './look';

/**
 * The app's colours follow the month's watercolour (光佑 2026-12-24: 「淺綠色的底色，可以跟整個水彩的背景搭配，也是每個月一起變」).
 * One quiet hue a month, so no colour is the app's own and none stands for a party. Read once when the app starts: a
 * month that turns while it is open changes at the next start, and nothing is worked out while a screen is drawn.
 * Words are near black (ink, muted) or primaryText, all 7:1 or more; the pale colours never carry words
 * (tests/ui/monthPalette.test.ts measures every pair).
 */
export interface MonthPalette { name: string; primary: string; primaryText: string; primarySoft: string; bar: string; background: string; surfaceMuted: string; border: string; borderStrong: string }
export const MONTH_PALETTES: readonly MonthPalette[] = [
  { name: '冬天的晨霧', primary: '#576C79', primaryText: '#2F3A41', primarySoft: '#C9D5DC', bar: '#A4B6C1', background: '#F3F5F5', surfaceMuted: '#F8F9F9', border: '#D4DADD', borderStrong: '#7A8991' },
  { name: '早春的梅花', primary: '#8C5D63', primaryText: '#462F32', primarySoft: '#DEC6CA', bar: '#C4A1A6', background: '#F6F3F3', surfaceMuted: '#F9F8F8', border: '#DED3D5', borderStrong: '#9A7F83' },
  { name: '復活節的日出', primary: '#816545', primaryText: '#493927', primarySoft: '#E4D4C0', bar: '#CDB498', background: '#F6F4F2', surfaceMuted: '#FAF9F7', border: '#E1D9D1', borderStrong: '#98836B' },
  { name: '細細的春雨', primary: '#526F65', primaryText: '#2F3F39', primarySoft: '#C9DBD5', bar: '#A5C0B6', background: '#F3F5F5', surfaceMuted: '#F8F9F9', border: '#D5DDDA', borderStrong: '#748B83' },
  { name: '五月的綠野', primary: '#55714B', primaryText: '#32422C', primarySoft: '#CDDEC6', bar: '#AAC4A1', background: '#F4F6F3', surfaceMuted: '#F8F9F8', border: '#D6DED3', borderStrong: '#768D6E' },
  { name: '六月的海邊', primary: '#487076', primaryText: '#2A4144', primarySoft: '#C4DDE1', bar: '#9DC2C8', background: '#F3F5F6', surfaceMuted: '#F8F9FA', border: '#D2DDDF', borderStrong: '#6C8C91' },
  { name: '夏天的白雲', primary: '#516D84', primaryText: '#2B3B47', primarySoft: '#C4D4E1', bar: '#9DB5C8', background: '#F3F4F6', surfaceMuted: '#F8F9FA', border: '#D2DADF', borderStrong: '#748897' },
  { name: '夏夜的星星', primary: '#646790', primaryText: '#313246', primarySoft: '#C8C9DD', bar: '#A3A5C2', background: '#F3F3F5', surfaceMuted: '#F8F8F9', border: '#D4D5DE', borderStrong: '#83849B' },
  { name: '金黃的稻田', primary: '#7B683A', primaryText: '#4A3E23', primarySoft: '#E8DBBD', bar: '#D2BF93', background: '#F7F5F2', surfaceMuted: '#FAF9F7', border: '#E2DDCF', borderStrong: '#958560' },
  { name: '楓葉', primary: '#8B604B', primaryText: '#4A3328', primarySoft: '#E4CCC0', bar: '#CDAA98', background: '#F6F4F2', surfaceMuted: '#FAF8F7', border: '#E1D6D1', borderStrong: '#9D8072' },
  { name: '傍晚的遠山', primary: '#7E6178', primaryText: '#41323E', primarySoft: '#DACBD7', bar: '#BEA7B9', background: '#F5F3F5', surfaceMuted: '#F9F8F9', border: '#DCD5DB', borderStrong: '#927F8E' },
  { name: '聖誕的星夜', primary: '#5A6A87', primaryText: '#2F3746', primarySoft: '#C6CFDE', bar: '#A1AEC4', background: '#F3F4F6', surfaceMuted: '#F8F8F9', border: '#D3D7DE', borderStrong: '#7C8698' },
];
export function taipeiMonth(now: Date = new Date()): number { return new Date(now.getTime() + 8 * 3_600_000).getUTCMonth() + 1; }
/** The month this run of the app is painted in: colours and backgrounds always agree. 外觀 may name another (look.ts). */
export const STARTED_MONTH = taipeiMonth();
export const PAINTED_MONTH = colourMonth(STARTED_LOOK, STARTED_MONTH);
export const MONTH_PALETTE = MONTH_PALETTES[PAINTED_MONTH - 1];

/** One colour laid over another: `part` of the first. */
export const mixed = (over: string, under: string, part: number): string => `#${[1, 3, 5].map((at) => Math.round(parseInt(over.slice(at, at + 2), 16) * part + parseInt(under.slice(at, at + 2), 16) * (1 - part)).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
export const NIGHT_PAGE = '#121212';
/** The same month by night: the page dark grey, words near white, the month's hue in its pale form for words and lines, in its own for fills. */
export const nightPalette = (day: MonthPalette): MonthPalette => ({ name: day.name, primary: mixed(day.primarySoft, day.bar, 0.35), primaryText: mixed(day.primarySoft, '#FFFFFF', 0.7), primarySoft: mixed(day.primary, NIGHT_PAGE, 0.42), bar: mixed(day.primary, NIGHT_PAGE, 0.7), background: NIGHT_PAGE, surfaceMuted: '#19191B', border: '#36363A', borderStrong: '#85838A' });
/** What the app wears now. */
export const PAINTED_PALETTE: MonthPalette = STARTED_NIGHT ? nightPalette(MONTH_PALETTE) : MONTH_PALETTE;
