import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { taipeiDate } from '../../domain/gamificationV1';
import { theme } from '../Theme';
import { useReduceMotion } from '../useReduceMotion';
import { PetalFall } from './PetalFall';
import { changeIcon, iconCanChange, iconIsGold } from './appIcon';
import { fallToday, THANKS_COLOURS, tierOf, useThanks } from './thanks2026';

/** On 我的帳戶, all of 2027: the thank-you with the member's own days, and 今天飄花. Nothing without 2026 points. */
export function ThanksSection({ memberId, onFall }: { memberId: string | null | undefined; onFall?: () => void }) {
  const today = taipeiDate(), thanks = useThanks(memberId), tier = tierOf(thanks, today), still = useReduceMotion();
  if (!tier) return null;
  const colours = THANKS_COLOURS[tier], falling = thanks.fall === today;
  return <View style={[styles.card, { backgroundColor: colours.soft, borderColor: colours.line }]}>
    <View style={styles.row}><View style={styles.words}><Text accessibilityRole="header" style={styles.title}>謝謝你 2026 一起讀經</Text><Text style={styles.note}>{`你讀了 ${thanks.points} 天，2027 年底前都有${tier === 'gold' ? '金邊' : '銀邊'}`}</Text></View></View>
    {iconCanChange() ? <IconRow line={colours.light} /> : null}
    <View style={[styles.row, styles.next, { borderTopColor: colours.light }]}>
      <View style={styles.words}><Text style={styles.title}>今天飄花</Text><Text style={styles.note}>{still ? '這支手機關了動畫' : falling ? '今天讀經頁整天都會飄' : '讀經頁飄當月的花瓣，飄一天'}</Text></View>
      {still ? null : <Pressable accessibilityRole="button" accessibilityLabel={falling ? '停下來' : '飄一天'} onPress={() => { fallToday(falling ? null : today); if (!falling) onFall?.(); }} style={styles.button}><Text style={styles.buttonText}>{falling ? '停下來' : '飄一天'}</Text></Pressable>}
    </View>
  </View>;
}

/** Always there and always both ways: 換成金色, then 換回原本的. */
function IconRow({ line }: { line: string }) {
  const [gold, setGold] = useState(iconIsGold), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false), label = gold ? '換回原本的' : '換成金色';
  const change = async () => {
    setBusy(true); setFailed(false);
    try { const now = await changeIcon(!gold); setFailed(now === gold); setGold(now); } catch { setFailed(true); } finally { setBusy(false); }
  };
  return <View style={[styles.row, styles.next, { borderTopColor: line }]}>
    <View style={styles.words}><Text style={styles.title}>金色圖示</Text><Text accessibilityLiveRegion="polite" style={styles.note}>{failed ? '沒有換成，請再點一次' : '桌面上的 App 圖示'}</Text></View>
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={() => { void change(); }} style={styles.button}><Text style={styles.buttonText}>{label}</Text></Pressable>
  </View>;
}

/** The fall as the button is pressed, over the page the button is on. */
export function useFallHere(): { fall: () => void; petals: React.ReactNode } {
  const [run, setRun] = useState(0);
  return { fall: () => setRun((now) => now + 1), petals: <PetalFall run={run} /> };
}
const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: 1.6, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingVertical: 11 }, next: { borderTopWidth: 1 }, words: { flex: 1 },
  title: { color: theme.colors.ink, fontSize: 17, lineHeight: 24, fontWeight: '800' }, note: { color: theme.colors.muted, fontSize: 15, lineHeight: 21 },
  button: { minWidth: 92, minHeight: 48, borderRadius: 12, borderWidth: 1.6, borderColor: theme.colors.primary, backgroundColor: theme.colors.surface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  buttonText: { color: theme.colors.primaryText, fontSize: 16, fontWeight: '800' },
});
