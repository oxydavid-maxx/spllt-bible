// Qingmu youth design tokens — direction "經頁邊註 / Marginalia".
// The app chrome behaves like the ruled margin of a printed reading-plan sheet:
// quiet, dense, ruled. Scripture (official YouVersion renderer) is the page.
// Contrast evidence: uiux-lane/analysis/contrast-report.txt (WCAG 2.2 AA).
import './textSize';
import { STARTED_NIGHT } from './look';
import { MONTH_PALETTE, PAINTED_PALETTE, type MonthPalette } from './monthPalette';

// Since 2026-12-24 the greens below come from the month's palette (monthPalette.ts); ink and muted never change.
// Two sets, one name for each use: a fill keeps its white words by night, so it is not the colour of words and lines
// (primary / primaryFill, ink / inkFill, danger / dangerFill). Read once, as the app starts (look.ts).
export const colorsFor = (month: MonthPalette, worn: MonthPalette, night: boolean) => ({
  background: worn.background,
  surface: night ? '#1F1F21' : '#FFFFFF', // cards, sheets, bars
  surfaceMuted: worn.surfaceMuted,
  ink: night ? '#F2F1EE' : '#1E1D1B', // everything that is read
  inkFill: night ? '#3A3A3E' : '#1E1D1B', // behind white words: a notice, a poster
  muted: night ? '#B9B7B2' : '#4A4743', // notes and times, 7:1 or more on every month's background
  primary: worn.primary, // icons and lines
  primaryFill: month.primary, // behind white words, 5:1 or more
  primaryText: worn.primaryText, // titles and links, 7:1 or more, on the surface and on primarySoft
  bar: worn.bar,
  primaryDeep: worn.primaryText,
  primaryDeepFill: night ? month.primary : month.primaryText, // behind white words
  primarySoft: worn.primarySoft,
  readAlong: night ? '#3A3B3A' : '#d5ddd8', // under the words being read aloud, as the scripture reader draws it in either light
  // clay = "needs you": pending sync, undo, blocked permission
  accent: night ? '#E8B088' : '#7E4215',
  accentSoft: night ? '#3A2A1C' : '#F8E9D6',
  warning: night ? '#E8B088' : '#7E4215', // accent alias kept for existing call sites
  warningSoft: night ? '#3A2A1C' : '#F8E9D6',
  danger: night ? '#F2A0A0' : '#8C2F2F',
  dangerFill: '#8C2F2F', // behind white words, 8.19:1
  // Gold is reserved for devotional calendar marks and chart dashes, never action buttons
  gold: night ? '#D9A93A' : '#9A6B0F', // legacy palette value; actions use primary
  goldText: night ? '#E0B860' : '#8A5F0A', // gold words on the surface, 5.4:1 or more
  goldOnPrimary: '#FFF6DC', // 靈修 marks on a filled cell or bar, 4.5:1 or more in every month
  goldLine: '#D2A645', // the dashed 靈修 line on charts (decorative)
  border: worn.border, // decorative hairline only (no 3:1 requirement)
  borderStrong: worn.borderStrong, // control boundary, 3:1 or more
  white: '#FFFFFF', // words and marks on a fill, never a surface
});
export const theme = {
  colors: colorsFor(MONTH_PALETTE, PAINTED_PALETTE, STARTED_NIGHT),
  // 4dp grid. lg (16) is the screen gutter, md (12) the section gap,
  // sm (8) the intra-card gap. Whitespace groups; it is never the default.
  spacing: { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 },
  radius: { card: 14, button: 12, chip: 10, pill: 999 },
  // One type scale, eight steps. Numbers carry the display weight; prose never does.
  type: {
    display: { size: 22, line: 30 },
    title: { size: 20, line: 28 },
    heading: { size: 17, line: 24 },
    body: { size: 15, line: 22 },
    label: { size: 14, line: 20 },
    caption: { size: 13, line: 18 },
    micro: { size: 12, line: 16 },
    metric: { size: 24, line: 30 },
  },
  // Touch: primary actions 48dp, secondary never below 44dp.
  // tapCompact was 44. On a 420dpi device 44dp rounds down to 43.8dp, so every control using it
  // measured BELOW even the 44dp floor: the date navigator, the reader's 指定經文 tabs, 下一段,
  // and 確認今日已完成讀經. 48 is the accessibility minimum, so a "compact" tap target smaller than
  // that is not a legitimate variant; the token stays for its 15 call sites but no longer undershoots.
  control: { tap: 48, tapCompact: 48, cta: 52, rail: 3, hairline: 1 },
} as const;
