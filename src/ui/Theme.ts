// Qingmu youth design tokens — direction "經頁邊註 / Marginalia".
// The app chrome behaves like the ruled margin of a printed reading-plan sheet:
// quiet, dense, ruled. Scripture (official YouVersion renderer) is the page.
// Contrast evidence: uiux-lane/analysis/contrast-report.txt (WCAG 2.2 AA).
import { MONTH_PALETTE } from './monthPalette';

// Since 2026-12-24 the greens below come from the month's palette (monthPalette.ts); ink and muted never change.
export const theme = {
  colors: {
    // paper + surfaces. background is deeper than RC13 #F4F7F3 so white cards read
    // as cards without spending extra whitespace to separate them.
    background: MONTH_PALETTE.background,
    surface: '#FFFFFF',
    surfaceMuted: MONTH_PALETTE.surfaceMuted,
    // ink
    ink: '#1E1D1B', // near black: everything that is read
    muted: '#4A4743', // notes and times, 7:1 or more on every month's background
    // evergreen = system and actions
    primary: MONTH_PALETTE.primary, // fills and icons; white words on it 5.3:1 or more
    primaryText: MONTH_PALETTE.primaryText, // titles and links, 7:1 or more, on white and on primarySoft
    bar: MONTH_PALETTE.bar,
    primaryDeep: MONTH_PALETTE.primaryText,
    primarySoft: MONTH_PALETTE.primarySoft,
    // clay = "needs you": pending sync, undo, blocked permission
    accent: '#7E4215', // 7.9:1 on surface
    accentSoft: '#F8E9D6',
    warning: '#7E4215', // accent alias kept for existing call sites
    warningSoft: '#F8E9D6',
    danger: '#8C2F2F', // 8.19:1 on surface
    // Gold is reserved for devotional calendar marks and chart dashes, never action buttons
    gold: '#9A6B0F', // legacy palette value; actions use primary
    goldText: '#8A5F0A', // gold words on white, 5.4:1
    goldOnPrimary: '#FFF6DC', // 靈修 marks on a filled cell or bar, 4.9:1 or more in every month
    goldLine: '#D2A645', // the dashed 靈修 line on charts (decorative)
    // rules
    border: MONTH_PALETTE.border, // decorative hairline only (no 3:1 requirement)
    borderStrong: MONTH_PALETTE.borderStrong, // control boundary, 3:1 or more
    white: '#FFFFFF',
  },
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
