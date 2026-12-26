import { useEffect, useMemo, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { PETALS, PETAL_VEINS } from '../watercolor/fall';
import { sceneOf } from '../watercolor/monthScene';
import { colourMonth, useLook } from '../look';
import { STARTED_MONTH } from '../monthPalette';
import { useReduceMotion } from '../useReduceMotion';
import { taipeiDate } from '../../domain/gamificationV1';
import { tierOf, useThanks } from './thanks2026';

/** Over by then, like the month's own fall (WCAG 2.2.2). */
export const PETAL_MS = 5_000;
export const PETAL_COUNT = 16;
/** All day long, in gusts: a few petals, then the page is still again. Something always moving would keep the phone drawing all day. */
export const GUST_EVERY_MS = 20_000, GUST_COUNT = 5;
const STEPS = 18, NEAR = [0.62, 0.8, 0.8, 1, 1, 1.3, 1.7];
export interface Petal { size: number; wait: number; life: number; near: number; x: number[]; y: number[]; turn: string[]; tip: string[]; seen: number[] }
/** One petal's whole way, worked out once: it lets go, gathers speed, swings and turns over, near ones larger and faster. */
export function petalWay(index: number, width: number, height: number, random: () => number = Math.random): Petal {
  const between = (from: number, to: number) => from + (to - from) * random(), near = NEAR[index % NEAR.length], life = between(2900, 3500), wait = index < 3 ? between(0, 200) : between(200, PETAL_MS - 3600);
  const from = between(0.12, 1.02) * width, top = between(0.06, 0.2) * height, speed = height * 0.17 * (0.72 + 0.32 * near), swing = between(11, 26) * (0.7 + 0.4 * near), pace = between(2.1, 3.3), phase = between(0, 6.28), drift = between(-46, -14), spin = between(150, 330) * (index % 2 ? 1 : -1), yaw = between(0, 360);
  const at = Array.from({ length: STEPS + 1 }, (_, step) => { const part = step / STEPS, seconds = part * life / 1000, free = Math.min(1, seconds / 0.55), fallen = seconds - 0.35 * (1 - Math.exp(-seconds / 0.35)), angle = pace * seconds + phase; return { part, free, fallen, angle }; });
  return { size: 19 * near * between(0.88, 1.12), wait, life, near,
    x: at.map(({ free, fallen, angle }) => from + drift * fallen + free * swing * (Math.sin(angle) - Math.sin(phase))),
    y: at.map(({ free, fallen, angle }) => top + speed * fallen - free * swing * 0.42 * (Math.cos(2 * angle) - Math.cos(2 * phase))),
    turn: at.map(({ free, angle }) => `${(30 * Math.cos(angle) * free + yaw).toFixed(1)}deg`), tip: at.map(({ part }) => `${(spin * part).toFixed(1)}deg`),
    seen: at.map(({ part }) => Math.min(1, part / 0.05) * (part > 0.72 ? (1 - part) / 0.28 : 1) * (near < 0.7 || near > 1.5 ? 0.6 : 0.92)) };
}

/** Petals in the colours of the picture the member has chosen, over whatever is on screen. `run`: each new number falls once; 0 is still. */
export function PetalFall({ run, count = PETAL_COUNT }: { run: number; count?: number }) {
  const still = useReduceMotion();
  return run > 0 && !still ? <Falling key={run} count={count} /> : null;
}
/** 讀經, on a day 今天飄花 was pressed: a whole fall as the page comes to the front, then a gust now and then for as long as it is there. */
export function ReaderPetals({ memberId, focused }: { memberId: string | null | undefined; focused: boolean }) {
  const today = taipeiDate(), thanks = useThanks(memberId), wanted = focused && thanks.fall === today && tierOf(thanks, today) !== null, [run, setRun] = useState(0);
  useEffect(() => {
    if (!wanted) return undefined;
    setRun(1);
    let timer: ReturnType<typeof setInterval> | null = null;
    const blow = () => { timer ??= setInterval(() => setRun((now) => now + 1), GUST_EVERY_MS); }, rest = () => { if (timer) clearInterval(timer); timer = null; };
    blow();
    // Nothing falls behind another app or a locked screen.
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') blow(); else rest(); });
    return () => { rest(); app.remove(); };
  }, [wanted]);
  return wanted ? <PetalFall run={run} count={run === 1 ? PETAL_COUNT : GUST_COUNT} /> : null;
}
function Falling({ count }: { count: number }) {
  const { width, height } = useWindowDimensions(), look = useLook(), [over, setOver] = useState(false);
  const colours = sceneOf(colourMonth(look, STARTED_MONTH)).colours;
  // Worked out once: a phone turned on its side finishes the fall it began.
  const petals = useMemo(() => Array.from({ length: count }, (_, index) => ({ way: petalWay(index, width, height), clock: new Animated.Value(0) })), []);
  useEffect(() => {
    const all = Animated.parallel(petals.map(({ way, clock }) => Animated.timing(clock, { toValue: 1, duration: way.life, delay: way.wait, easing: Easing.linear, useNativeDriver: true })));
    all.start(() => setOver(true));
    return () => all.stop();
  }, [petals]);
  if (over) return null;
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.air}>{petals.map(({ way, clock }, index) => {
    const steps = way.x.map((_, step) => step / STEPS), along = <T extends string | number>(outputRange: T[]) => clock.interpolate({ inputRange: steps, outputRange: outputRange as number[] });
    return <Animated.View key={index} style={[styles.petal, { opacity: along(way.seen), transform: [{ perspective: 700 }, { translateX: along(way.x) }, { translateY: along(way.y) }, { rotateZ: along(way.turn) }, { rotateX: along(way.tip) }] }]}>
      <Svg width={way.size} height={way.size} viewBox="0 0 40 40">
        <Defs><LinearGradient id={`petal${index}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={colours[index % 2 ? 0 : 1]} /><Stop offset="1" stopColor={colours[index % 2]} /></LinearGradient></Defs>
        <Path d={PETALS[index % PETALS.length]} fill={`url(#petal${index})`} /><Path d={PETAL_VEINS} stroke="#ffffff" strokeOpacity={0.45} strokeWidth={1.1} fill="none" />
      </Svg>
    </Animated.View>;
  })}</View>;
}
const styles = StyleSheet.create({ air: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden', zIndex: 20 }, petal: { position: 'absolute', left: 0, top: 0 } });
