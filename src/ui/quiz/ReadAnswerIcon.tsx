import Svg, { Path } from 'react-native-svg';

/** 讀經答題: an open book and a pencil. The font's own open book blurs at 24 dp (光佑 2026-12-24). */
export function ReadAnswerIcon({ color, size }: { color: string; size: number }) {
  return <Svg width={size + 1} height={size + 1} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M12 6.5C10 5 6.5 4.5 3 5v13c3.5-.5 7 0 9 1.5" /><Path d="M12 6.5V19.5" /><Path d="M12 6.5C13.5 5.4 15.5 4.8 18 4.8" /><Path d="M14.5 19l.6-3.1 5-5 2.4 2.4-5 5z" />
  </Svg>;
}
