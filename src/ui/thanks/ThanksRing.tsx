import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { THANKS_COLOURS, type ThanksTier } from './thanks2026';

/** A ring of paint around the avatar: three thin washes, none quite on the other. Without a tier, the avatar alone. */
export function ThanksRing({ tier, size, children }: { tier: ThanksTier | null; /** The avatar's own width. */ size: number; children: ReactNode }) {
  if (!tier) return <>{children}</>;
  const { line, light } = THANKS_COLOURS[tier], wash = (grow: number, x: number, y: number, width: number, colour: string, opacity: number) =>
    <View pointerEvents="none" style={[styles.wash, { width: size + grow * 2, height: size + grow * 2, borderRadius: size / 2 + grow, left: -grow + x, top: -grow + y, borderWidth: width, borderColor: colour, opacity }]} />;
  return <View style={{ width: size, height: size }}>
    {wash(5, 0.6, -0.4, 4, light, 0.85)}{wash(4.5, -0.5, 0.5, 3, line, 0.75)}{wash(5.5, 0, 0.3, 1.5, line, 0.55)}
    {children}
  </View>;
}
const styles = StyleSheet.create({ wash: { position: 'absolute' } });
