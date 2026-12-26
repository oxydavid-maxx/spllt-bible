import { useEffect } from 'react';
import { BackHandler, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { taipeiDate } from '../../domain/gamificationV1';
import type { QuizClient } from '../../services/quizClient';
import { GOLD_ICON } from '../brandIcon';
import { theme } from '../Theme';
import { subscribeAppActive } from '../../services/appVisibility';
import { useAuthSnapshot } from '../../services/authSession';
import { useAccessSnapshot, useQuizClient } from '../quiz/accessStore';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { closeThanks, keepPoints, openThanks, seeEarly, THANKS_COLOURS, THANKS_YEAR_ENDS, tierOf, useThanks, welcomed } from './thanks2026';

/** In the root layout: for a member who has 答題, once the server has said so. */
export function ThanksGate() {
  const { access, status } = useAccessSnapshot(), client = useQuizClient(), auth = useAuthSnapshot();
  return <ThanksHost early={access.previewUpdates} client={status === 'ready' && access.quiz ? client : null} memberId={auth.status === 'signed-in' ? auth.session?.memberId ?? null : null} />;
}

const RETRIES_MS = [2_000, 5_000, 15_000], ASK_AGAIN_MS = 6 * 3_600_000;
/**
 * Asks for the member's 2026 points at each start and return (once and for all after they have settled), and says the thank-you the first time
 * the app opens with them. Drawn in the app's own window, not as a Modal: a question the app must ask (MemberGates) opens over it.
 */
export function ThanksHost({ client, memberId, early = false }: { early?: boolean; client: Pick<QuizClient, 'getPoints'> | null; memberId: string | null }) {
  const today = taipeiDate(), thanks = useThanks(memberId), tier = tierOf(thanks, today);
  useEffect(() => {
    if (!memberId || today >= THANKS_YEAR_ENDS) { closeThanks(); return; }
    let current = true;
    let answered = 0, asking = false, again: ReturnType<typeof setTimeout> | null = null;
    const ask = async (tries: readonly number[]) => {
      if (again) clearTimeout(again); again = null;
      const kept = await openThanks(memberId);
      if (!current) return;
      seeEarly(memberId, early);
      if (!client || kept.settled || asking || Date.now() - answered < ASK_AGAIN_MS) return;
      asking = true;
      const day = taipeiDate();
      try { const view = await client.getPoints(day.slice(0, 7)); if (current && view.points2026 !== null) { answered = Date.now(); keepPoints(memberId, view.points2026, day); } }
      catch { if (current && tries.length) again = setTimeout(() => { void ask(tries.slice(1)); }, tries[0]); }
      finally { asking = false; }
    };
    void ask(RETRIES_MS);
    // Back in front: a start without a connection, or a day made up since.
    const stop = subscribeAppActive(() => { void ask(RETRIES_MS); });
    return () => { current = false; stop(); if (again) clearTimeout(again); };
  }, [client, memberId, early]);
  const shown = tier !== null && (thanks.welcomed === null || (thanks.welcomed === 'silver' && tier === 'gold')), done = () => { if (tier) welcomed(tier); };
  useAutoUpdateHold(shown, '謝謝你 2026');
  useEffect(() => { if (!shown) return undefined; const back = BackHandler.addEventListener('hardwareBackPress', () => { done(); return true; }); return () => back.remove(); }, [shown, tier]);
  if (!shown) return null;
  const colours = THANKS_COLOURS[tier], name = tier === 'gold' ? '金邊' : '銀邊';
  return <View accessibilityViewIsModal style={styles.cover}><ScrollView style={styles.scroll} contentContainerStyle={styles.middle}><View style={[styles.card, { backgroundColor: colours.soft, borderColor: colours.line }]}>
    <Image source={GOLD_ICON} accessibilityIgnoresInvertColors style={styles.icon} />
    <Text accessibilityRole="header" style={styles.title}>{'謝謝你 2026\n一起讀經'}</Text>
    <Text style={styles.days}>{`你讀了 ${thanks.points} 天`}</Text>
    <Text style={styles.words}>{`2027 這一整年，\n你的名字有一圈${name}。`}</Text>
    <Text style={styles.note}>在「積分」的右上角，隨時看得到。</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="開始讀經" onPress={done} style={styles.button}><Text style={styles.buttonText}>開始讀經</Text></Pressable>
  </View></ScrollView></View>;
}
const styles = StyleSheet.create({
  cover: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 30, elevation: 30, backgroundColor: 'rgba(20,24,27,0.6)' }, scroll: { flex: 1 }, middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 400, borderRadius: 20, borderWidth: 3, backgroundColor: theme.colors.surface, alignItems: 'center', paddingHorizontal: 20, paddingVertical: 24, gap: 10 },
  icon: { width: 88, height: 88, borderRadius: 20 }, title: { color: theme.colors.primaryText, fontSize: 25, lineHeight: 35, fontWeight: '800', textAlign: 'center', marginTop: 4 },
  days: { color: theme.colors.ink, fontSize: 21, lineHeight: 30, fontWeight: '800' }, words: { color: theme.colors.ink, fontSize: 17, lineHeight: 26, textAlign: 'center' }, note: { color: theme.colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  button: { alignSelf: 'stretch', minHeight: 50, borderRadius: 13, backgroundColor: theme.colors.primaryFill, alignItems: 'center', justifyContent: 'center', marginTop: 8 }, buttonText: { color: theme.colors.white, fontSize: 18, fontWeight: '800' },
});
