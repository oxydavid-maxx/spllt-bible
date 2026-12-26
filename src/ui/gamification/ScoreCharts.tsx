import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { drawnText } from '../textSize';
import { theme } from '../Theme';
import { CHART, climbLine, monthBars, shortNumber, type BoardNumbers } from './pointsBoardModel';

/** 累積: one line that only climbs. 每月: one plain bar a month, one colour (光佑 2026-12-24). Shared by 積分 and a friend's page. */
const box = `0 0 ${CHART.width} ${CHART.height}`;
export const ClimbChart = memo(function ClimbChart({ climb, today, unit }: { climb: BoardNumbers['climb']; today: string; unit: string }) {
  const chart = climbLine(climb, today, drawnText(12, 15));
  if (!chart) return null;
  return <View accessible accessibilityRole="image" accessibilityLabel={`從開始累積到今天，${shortNumber(climb.at(-1)!.value)} ${unit}`} style={styles.chart}><Svg width="100%" height="100%" viewBox={box}>
    {chart.ticks.map((tick, index) => <Line key={`l${tick.y}`} x1={CHART.left} x2={CHART.width - CHART.right} y1={tick.y} y2={tick.y} stroke={index === 0 ? theme.colors.borderStrong : theme.colors.border} strokeWidth={1} />)}
    {chart.ticks.map((tick) => <SvgText key={`t${tick.y}`} x={CHART.left - 5} y={tick.y + 4} textAnchor="end" fontSize={drawnText(12, 15)} fill={theme.colors.muted}>{tick.label}</SvgText>)}
    <Polygon points={chart.area} fill={theme.colors.primarySoft} fillOpacity={0.6} /><Polyline points={chart.line} fill="none" stroke={theme.colors.primary} strokeWidth={3} strokeLinejoin="round" />
    {chart.dots.map((dot) => <Circle key={`d${dot.x}`} cx={dot.x} cy={dot.y} r={4} fill={theme.colors.surface} stroke={theme.colors.primary} strokeWidth={2.5} />)}
    <Circle cx={chart.end.x} cy={chart.end.y} r={5} fill={theme.colors.primary} />
    {chart.months.map((month) => <SvgText key={month.label} x={month.x} y={CHART.height - 11} textAnchor={month.x < 60 ? 'start' : 'middle'} fontSize={drawnText(12, 15)} fill={theme.colors.muted}>{month.label}</SvgText>)}
    <SvgText x={CHART.width - CHART.right} y={CHART.height - 11} textAnchor="end" fontSize={drawnText(12, 15)} fill={theme.colors.muted}>今天</SvgText>
  </Svg></View>;
});
export const MonthChart = memo(function MonthChart({ months, unit }: { months: BoardNumbers['months']; unit: string }) {
  const chart = monthBars(months);
  return <View accessible accessibilityRole="image" accessibilityLabel={chart.bars.map((bar) => `${Number(bar.month.slice(5))} 月 ${bar.label} ${unit}`).join('，')} style={styles.chart}><Svg width="100%" height="100%" viewBox={box}>
    <Line x1={4} x2={CHART.width - 4} y1={chart.base} y2={chart.base} stroke={theme.colors.borderStrong} strokeWidth={1} />
    {chart.bars.map((bar) => <Rect key={`b${bar.month}`} x={bar.left} y={bar.y} width={bar.width} height={bar.height} rx={2} fill={theme.colors.bar} />)}
    {chart.bars.map((bar) => <SvgText key={`v${bar.month}`} x={bar.x} y={bar.y - 6} textAnchor="middle" fontSize={chart.many ? drawnText(11, 12) : drawnText(16, 17)} fontWeight="800" fill={theme.colors.primaryText}>{bar.label}</SvgText>)}
    {chart.bars.map((bar) => <SvgText key={`n${bar.month}`} x={bar.x} y={CHART.height - 12} textAnchor="middle" fontSize={chart.many ? drawnText(11, 12) : drawnText(13, 16)} fill={theme.colors.muted}>{bar.name}</SvgText>)}
  </Svg></View>;
});
const styles = StyleSheet.create({ chart: { width: '100%', aspectRatio: CHART.width / CHART.height } });
