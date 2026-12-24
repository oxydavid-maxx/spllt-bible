import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text } from 'react-native';
import type { CompletionAwardEvent } from '../services/completionController';
import { taipeiDate } from '../domain/gamificationV1';
import { theme } from './Theme';

export interface DevotionCompletionEvent { kind: 'devotion'; taskDate: string; operationId: string }
export type CompletionFeedbackEvent = CompletionAwardEvent | DevotionCompletionEvent;

/** `leaf`: 2027's page, where reading grows a leaf and earns no points of its own (光佑 2026-12-24). */
export function buildCompletionAwardMessage(event: CompletionFeedbackEvent, today = taipeiDate(), leaf = false): string {
  const dateLabel = event.taskDate === today
    ? '今日'
    : `${Number(event.taskDate.slice(5, 7))}月${Number(event.taskDate.slice(8, 10))}日`;
  if ('kind' in event && event.kind === 'devotion') return `完成${event.taskDate === today ? '' : ' '}${dateLabel}靈修了！`;
  if (leaf) return `${event.taskDate === today ? '今天' : `${Number(event.taskDate.slice(5, 7))}/${Number(event.taskDate.slice(8, 10))} `}讀完了，多一片葉子`;
  return `+${(event as CompletionAwardEvent).pointsDelta} 分　完成${dateLabel}讀經了！`;
}

/** `bottomOffset` floats the award up from just above a bottom action (the Reader's ○) instead of under the header. */
/** Under the award the first time narration completed a day by itself (朗讀聽完就算讀完, 光佑 2026-12-13); never again. */
export const LISTEN_COMPLETION_NOTE = '朗讀聽完就算讀完，可在我的帳戶關掉';

/** `note`: one small line under the award, for the event with that operationId only. */
export function CompletionAwardFeedback({ event, onFinished, bottomOffset, note, leaf = false }: { leaf?: boolean; event: CompletionFeedbackEvent | null; onFinished: (operationId: string) => void; bottomOffset?: number; note?: { operationId: string; text: string } | null }) {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => { if (active) setReduceMotion(enabled); }).catch(() => { if (active) setReduceMotion(false); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => setReduceMotion(enabled));
    return () => { active = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    if (!event || reduceMotion === null) return undefined;
    opacity.setValue(0);
    translateY.setValue(reduceMotion ? 0 : 8);
    const animation = Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: reduceMotion ? 0 : 250, useNativeDriver: true }),
      ]),
      Animated.delay(1_750),
      Animated.timing(opacity, { toValue: 0, duration: 500, useNativeDriver: true }),
    ]);
    animation.start(({ finished }) => { if (finished) onFinishedRef.current(event.operationId); });
    return () => animation.stop();
  }, [event?.operationId, reduceMotion, opacity, translateY]);

  if (!event || reduceMotion === null) return null;
  return <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.container, bottomOffset !== undefined && [styles.aboveAction, { bottom: bottomOffset }], { opacity, transform: [{ translateY }] }]}>
    <Text style={styles.label}>{buildCompletionAwardMessage(event, undefined, leaf)}{note && note.operationId === event.operationId ? <Text style={styles.note}>{`\n${note.text}`}</Text> : null}</Text>
  </Animated.View>;
}

const styles = StyleSheet.create({
  container: { position: 'absolute', top: 82, left: theme.spacing.lg, right: theme.spacing.lg, alignItems: 'center', zIndex: 20 },
  aboveAction: { top: undefined, right: theme.spacing.sm, alignItems: 'flex-start' },
  note: { fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line, fontWeight: '600' },
  label: { color: theme.colors.white, backgroundColor: theme.colors.ink, borderRadius: theme.radius.chip, overflow: 'hidden', paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm, fontSize: theme.type.label.size, lineHeight: theme.type.label.line, fontWeight: '800' },
});
