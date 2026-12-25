import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { lightChanged, setLook, STARTED_NIGHT, useLook, type Look, type LookBackground, type LookNight } from './look';
import { restartInNewLight } from './restartInNewLight';
import { SettingSwitchRow } from './SettingSwitchRow';
import { keepTextSize, STARTED_SIZE, TEXT_SIZES, type TextSizeId } from './textSize';
import { theme } from './Theme';
import { lookPicture } from './watercolor/lookPictures';

/** 外觀 (光佑 2026-12-25: 「應該要讓大家可以自己改自己的 background」): the ⋯ sheet's own page, like 選擇譯本. */
const NAMES = ['晨霧', '梅花', '日出', '春雨', '綠野', '海邊', '白雲', '星星', '稻田', '楓葉', '遠山', '星夜'];
export const lookName = ({ background }: Look): string => background === 'month' ? '跟著月份' : background === 'plain' ? '素色' : NAMES[background - 1];
const CHOICES: readonly LookBackground[] = ['month', 'plain', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const NIGHTS: ReadonlyArray<readonly [LookNight, name: string, words: string]> = [
  ['auto', '晚上自動', '晚上 6 點到早上 6 點深色，其他時間白底'], ['system', '跟手機', '手機設成深色，這裡就跟著深色'],
  ['dark', '一直深色', '一直是深色'], ['light', '一直白底', '一直是白底'],
];

export function LookPage({ onBack, onClose, onScriptureSize }: { onBack: () => void; onClose: () => void; /** 字的大小 goes for the scripture as well: its own size, kept before the app starts again. */ onScriptureSize?: (points: number) => void | Promise<void> }) {
  const look = useLook();
  // From dark to 跟手機 the phone needs a moment to say its own light again, so the app simply starts again and asks then.
  const chooseNight = (night: LookNight) => { if (night !== look.night) void setLook({ night }).then(() => { if (lightChanged() || (night === 'system' && STARTED_NIGHT)) return restartInNewLight(); }); };
  const [sizing, setSizing] = useState(false);
  const chooseSize = async (id: TextSizeId) => {
    if (sizing || id === STARTED_SIZE.id) return;
    setSizing(true);
    try { await onScriptureSize?.(TEXT_SIZES.find((size) => size.id === id)!.scripture); } catch { /* the scripture keeps its size */ }
    await keepTextSize(id); await restartInNewLight(); setSizing(false);
  };
  return <>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="返回更多閱讀工具" onPress={onBack} style={styles.side}><Text style={styles.link}>返回</Text></Pressable>
      <Text accessibilityRole="header" style={styles.heading}>外觀</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="關閉外觀" onPress={onClose} style={styles.side}><Text style={styles.link}>關閉</Text></Pressable>
    </View>
    <ScrollView style={styles.scroller} contentContainerStyle={styles.content}>
      <Text style={styles.note}>只改這支手機。讀經頁馬上換，其他頁下次打開 App 換。</Text>
      <Text accessibilityRole="header" style={styles.heading}>字的大小</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="字的大小" style={styles.sizes}>
        {TEXT_SIZES.map(({ id, name }, at) => { const chosen = id === STARTED_SIZE.id; return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={`字${name}`} accessibilityState={{ checked: chosen, disabled: sizing }} disabled={sizing} onPress={() => { void chooseSize(id); }} style={[styles.size, chosen && styles.nightChosen]}>
          <Text style={[styles.sample, { fontSize: [16, 19, 22, 26, 30][at] }, chosen && styles.nightNameChosen]}>字</Text><Text numberOfLines={1} style={[styles.name, chosen && styles.nightNameChosen]}>{name}</Text>
        </Pressable>; })}
      </View>
      <Text style={styles.note}>整個 App 和經文一起變。選好 App 會重新打開一下。</Text>
      <Text accessibilityRole="header" style={styles.heading}>背景</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="背景" style={styles.grid}>
        {CHOICES.map((background) => {
          const chosen = look.background === background, name = lookName({ ...look, background });
          return <Pressable key={background} accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ checked: chosen }} onPress={() => { if (!chosen) void setLook({ background }); }} style={styles.choice}>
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
        onPress={() => { void setLook({ motion: !look.motion }); }}
      />
      <Text accessibilityRole="header" style={styles.heading}>夜間模式</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="夜間模式" style={styles.nights}>
        {NIGHTS.map(([night, name]) => {
          const chosen = look.night === night;
          return <Pressable key={night} accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ checked: chosen }} onPress={() => chooseNight(night)} style={[styles.night, chosen && styles.nightChosen]}>
            <Text style={[styles.nightName, chosen && styles.nightNameChosen]}>{name}</Text>
          </Pressable>;
        })}
      </View>
      <Text accessibilityLiveRegion="polite" style={styles.note}>{NIGHTS.find(([night]) => night === look.night)![2]}。變色時 App 會重新打開一下。</Text>
    </ScrollView>
  </>;
}

const styles = StyleSheet.create({
  sizes: { flexDirection: 'row', gap: 6 }, size: { flex: 1, minHeight: 74, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 6, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }, sample: { color: theme.colors.ink, fontWeight: '700' },
  header: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg },
  side: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  link: { color: theme.colors.primaryText, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  heading: { color: theme.colors.ink, fontSize: theme.type.title.size, lineHeight: theme.type.title.line, fontWeight: '800' },
  scroller: { flexShrink: 1 },
  content: { paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.lg, gap: theme.spacing.sm },
  note: { color: theme.colors.muted, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: theme.spacing.sm },
  choice: { width: '20%', alignItems: 'center', paddingHorizontal: 4, gap: 2 },
  frame: { width: '100%', aspectRatio: 0.78, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surface },
  frameChosen: { borderWidth: 3, borderColor: theme.colors.primary },
  picture: { width: '100%', height: '100%' },
  nights: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  night: { flexGrow: 1, flexBasis: 76, minHeight: theme.control.tap, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.button, borderWidth: 1, borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surface },
  nightChosen: { backgroundColor: theme.colors.primaryFill, borderColor: theme.colors.primaryFill },
  nightName: { color: theme.colors.ink, fontSize: theme.type.label.size, lineHeight: theme.type.label.line, fontWeight: '700' },
  nightNameChosen: { color: theme.colors.white },
  name: { color: theme.colors.ink, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
  nameChosen: { color: theme.colors.primaryText, fontWeight: '800' },
});
