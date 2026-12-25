import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { setLook, useLook, type Look, type LookBackground } from './look';
import { SettingSwitchRow } from './SettingSwitchRow';
import { theme } from './Theme';
import { lookPicture } from './watercolor/lookPictures';

/** 外觀 (光佑 2026-12-25: 「應該要讓大家可以自己改自己的 background」): the ⋯ sheet's own page, like 選擇譯本. */
const NAMES = ['晨霧', '梅花', '日出', '春雨', '綠野', '海邊', '白雲', '星星', '稻田', '楓葉', '遠山', '星夜'];
export const lookName = ({ background }: Look): string => background === 'month' ? '跟著月份' : background === 'plain' ? '素色' : NAMES[background - 1];
const CHOICES: readonly LookBackground[] = ['month', 'plain', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function LookPage({ onBack, onClose }: { onBack: () => void; onClose: () => void }) {
  const look = useLook();
  return <>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="返回更多閱讀工具" onPress={onBack} style={styles.side}><Text style={styles.link}>返回</Text></Pressable>
      <Text accessibilityRole="header" style={styles.heading}>外觀</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="關閉外觀" onPress={onClose} style={styles.side}><Text style={styles.link}>關閉</Text></Pressable>
    </View>
    <ScrollView style={styles.scroller} contentContainerStyle={styles.content}>
      <Text style={styles.note}>只改這支手機。讀經頁馬上換，其他頁下次打開 App 換。</Text>
      <Text accessibilityRole="header" style={styles.heading}>背景</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="背景" style={styles.grid}>
        {CHOICES.map((background) => {
          const chosen = look.background === background, name = lookName({ ...look, background });
          return <Pressable key={background} accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ checked: chosen }} onPress={() => { if (!chosen) setLook({ background }); }} style={styles.choice}>
            <View style={[styles.frame, chosen && styles.frameChosen]}>{background === 'plain' ? null : <Image source={lookPicture(background)} fadeDuration={0} resizeMode="cover" style={styles.picture} />}</View>
            <Text numberOfLines={1} style={[styles.name, chosen && styles.nameChosen]}>{name}</Text>
          </Pressable>;
        })}
      </View>
      <SettingSwitchRow
        label="動畫"
        description="每天第一次打開時動一下，5 秒就停"
        enabled={look.motion}
        hint={look.motion ? '目前開啟，點一下關閉' : '目前關閉，點一下開啟'}
        onPress={() => setLook({ motion: !look.motion })}
      />
    </ScrollView>
  </>;
}

const styles = StyleSheet.create({
  header: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg },
  side: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  link: { color: theme.colors.primaryText, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  heading: { color: theme.colors.ink, fontSize: theme.type.title.size, lineHeight: theme.type.title.line, fontWeight: '800' },
  scroller: { flexShrink: 1 },
  content: { paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.lg, gap: theme.spacing.sm },
  note: { color: theme.colors.muted, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: theme.spacing.sm },
  choice: { width: '20%', alignItems: 'center', paddingHorizontal: 4, gap: 2 },
  frame: { width: '100%', aspectRatio: 0.78, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.white },
  frameChosen: { borderWidth: 3, borderColor: theme.colors.primary },
  picture: { width: '100%', height: '100%' },
  name: { color: theme.colors.ink, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
  nameChosen: { color: theme.colors.primaryText, fontWeight: '800' },
});
