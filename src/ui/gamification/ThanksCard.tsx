import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { createGamificationApiClient, Reward } from '../../services/gamificationApiClient';
import { theme } from '../Theme';

/**
 * 「謝謝你 2026 一起讀經」 (光佑 2026-12-26): whoever has 2026 points picks one of two gifts, the film together on 1/30–31
 * or a small gift, and can change their mind. Without 2026 points there is no card, and on 2027-02-01 it is gone.
 * A pick is the member's 目標獎品, and the two are rows of the prize sheet (青年部獎品 and 主堂獎品, by these names), so
 * the server is as it was. The card shows only while both are listed for the member's own side.
 */
export const THANKS_ENDS = '2027-02-01';
export const GIFTS = [
  { name: '一起看電影', note: '1/30–31，我們包場' },
  { name: '精美小禮物', note: '不看電影的，選這個' },
] as const;
export type GiftClient = Pick<ReturnType<typeof createGamificationApiClient>, 'getRewards' | 'getProfile' | 'setRewardTarget'>;
interface Gifts { list: Reward[]; picked: string | null }
// What this member last saw, kept while the app runs: the card opens in its place instead of pushing the page down.
let remembered: { memberId: string; gifts: Gifts } | null = null;

export function ThanksCard({ client, memberId, today, points, active }: { client: GiftClient; memberId: string; today: string; points: number | null; active: boolean }) {
  const [gifts, setGifts] = useState<Gifts | null>(remembered?.memberId === memberId ? remembered.gifts : null);
  const [saving, setSaving] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false), live = useRef(true), picks = useRef(0);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const due = today < THANKS_ENDS && points !== null && points > 0;
  const keep = (next: Gifts) => { remembered = { memberId, gifts: next }; if (live.current) setGifts(next); };
  useEffect(() => {
    if (!due || !active) return;
    let current = true;
    const before = picks.current;
    Promise.all([client.getRewards(), client.getProfile(memberId, 'me', today.slice(0, 7))]).then(([list, profile]) => {
      // A pick made since this was asked knows better than the answer.
      if (current && picks.current === before) keep({ list, picked: profile.private?.targetReward?.rewardId ?? null });
    }, () => undefined);
    return () => { current = false; };
  }, [client, memberId, due, active, today]);
  if (!due || !gifts) return null;
  const rows = GIFTS.flatMap((gift) => { const reward = gifts.list.find((one) => one.active && one.name === gift.name); return reward ? [{ ...gift, id: reward.rewardId }] : []; });
  if (rows.length !== GIFTS.length) return null;
  const chosen = rows.some((row) => row.id === gifts.picked);
  const pick = async (id: string) => {
    if (busy.current || id === gifts.picked) return;
    busy.current = true; picks.current += 1; setSaving(id); setFailed(false);
    try { await client.setRewardTarget(id); keep({ ...gifts, picked: id }); }
    catch { if (live.current) setFailed(true); }
    finally { busy.current = false; if (live.current) setSaving(null); }
  };
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>謝謝你 2026 一起讀經</Text>
    <Text style={styles.note}>{`你有 ${points} 分，選一樣送給你`}</Text>
    {rows.map((row) => { const on = row.id === gifts.picked, label = on ? '✓ 已加入' : saving === row.id ? '儲存中' : chosen ? '改選' : '加入';
      return <View key={row.id} style={styles.row}>
        <View style={styles.words}><Text style={styles.name}>{row.name}</Text><Text style={styles.note}>{row.note}</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel={`${row.name}，${on ? '已加入' : label}`} accessibilityState={{ selected: on, busy: saving === row.id }} disabled={on || saving !== null} onPress={() => { void pick(row.id); }} style={[styles.button, on && styles.on]}>
          <Text style={[styles.buttonText, on && styles.onText]}>{label}</Text>
        </Pressable>
      </View>; })}
    {failed ? <Text accessibilityRole="alert" style={styles.failed}>沒有存到，請檢查網路，再點一次。</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.surface, borderRadius: 14, paddingTop: 12, paddingBottom: 4, paddingHorizontal: 14 },
  title: { color: theme.colors.primaryText, fontSize: 18, fontWeight: '800' }, note: { color: theme.colors.muted, fontSize: 15, lineHeight: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, borderTopWidth: 1, borderTopColor: theme.colors.border, paddingVertical: 10, marginTop: 6 },
  words: { flex: 1 }, name: { color: theme.colors.ink, fontSize: 17, lineHeight: 24, fontWeight: '800' },
  button: { minWidth: 88, minHeight: 48, borderRadius: 12, borderWidth: 1.6, borderColor: theme.colors.primaryFill, backgroundColor: theme.colors.surface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  buttonText: { color: theme.colors.primaryText, fontSize: 16, fontWeight: '800' }, on: { backgroundColor: theme.colors.primaryFill }, onText: { color: theme.colors.white },
  failed: { color: theme.colors.ink, fontSize: 15, lineHeight: 22, paddingBottom: 8 },
});
