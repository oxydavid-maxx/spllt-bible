import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { createGamificationApiClient, PersonListItem } from '../../services/gamificationApiClient';
import { PageHeader } from '../PageHeader';
import { theme } from '../Theme';
import { FriendQrPanel } from './FriendQrPanel';
import { PeopleList } from './PeopleList';

/** 好友, 加好友 and 掃朋友的 as pages with one header of their own (光佑 2026-12-24, 第十七版 e2–e7). 積分 owns what they do. */
export function FriendsPage({ people, scores, added, selected, error, onBack, onAdd, onSelect, onRemove, children }: { people: PersonListItem[]; scores: Readonly<Record<string, number>>; /** Just added: said once, and first in the list. */ added: string | null; selected: string | null; error: string | null; onBack: () => void; onAdd: () => void; onSelect: (person: PersonListItem) => void; onRemove: () => void; /** The chosen friend's own numbers. */ children: ReactNode }) {
  const nameOf = (memberId: string | null) => people.find((person) => person.memberId === memberId)?.displayName ?? '';
  return <SafeAreaView edges={['top']} style={styles.page}>
    {selected !== null ? <PageHeader title={nameOf(selected)} onBack={onBack} right={<Pressable accessibilityRole="button" accessibilityLabel="移除好友" onPress={onRemove} style={styles.menu}><Text style={styles.menuText}>⋯</Text></Pressable>} />
      : <PageHeader title="好友" onBack={onBack} right={<Pressable accessibilityRole="button" accessibilityLabel="加好友" onPress={onAdd} style={styles.add}><Text style={styles.addText}>＋ 加好友</Text></Pressable>} />}
    <View style={[styles.body, styles.pad]}>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {added !== null && selected === null ? <Text accessibilityLiveRegion="polite" style={[styles.added, styles.left]}>{`✓ ${nameOf(added)}已經是你的好友`}</Text> : null}
      {selected !== null ? children : <PeopleList people={added === null ? people : [...people].sort((left, right) => Number(right.memberId === added) - Number(left.memberId === added))} scores={scores} onSelect={onSelect} />}
    </View>
  </SafeAreaView>;
}

export function AddFriendPage({ client, notice, onBack, onScan }: { client: ReturnType<typeof createGamificationApiClient>; /** Somebody who just scanned this code. */ notice: string | null; onBack: () => void; onScan: () => void }) {
  return <SafeAreaView edges={['top']} style={styles.page}>
    <PageHeader title="加好友" onBack={onBack} />
    <ScrollView style={styles.body} contentContainerStyle={styles.pad}>
      <View style={styles.card}><Text style={styles.cardTitle}>我的 QR code</Text><FriendQrPanel client={client} mode="show" plain />
        {notice ? <Text accessibilityLiveRegion="polite" style={styles.added}>{`✓ ${notice}已經是你的好友`}</Text> : <Text style={styles.hint}>請朋友掃這個</Text>}</View>
      <Pressable accessibilityRole="button" accessibilityLabel="掃朋友的 QR code" onPress={onScan} style={styles.big}><Text style={styles.bigText}>掃朋友的 QR code</Text></Pressable>
    </ScrollView>
  </SafeAreaView>;
}

export function ScanPage({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  return <SafeAreaView edges={['top']} style={styles.dark}>
    <View style={styles.darkBar}><Pressable accessibilityRole="button" accessibilityLabel="返回加好友" hitSlop={8} onPress={onBack} style={styles.darkBack}><Text style={styles.darkTitle}>‹</Text></Pressable><Text accessibilityRole="header" style={styles.darkTitle}>掃朋友的 QR code</Text><View style={styles.darkBack} /></View>
    <View style={styles.scan}>{children}</View><Text style={styles.scanHint}>對準朋友的 QR code</Text>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.surface }, body: { flex: 1, backgroundColor: theme.colors.background }, pad: { paddingHorizontal: 12, paddingTop: 8, gap: 8 },
  menu: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }, menuText: { color: theme.colors.ink, fontSize: 32, lineHeight: 36, fontWeight: '800' },
  add: { minHeight: 36, justifyContent: 'center', paddingHorizontal: theme.spacing.md, borderRadius: 20, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }, addText: { color: theme.colors.primaryText, fontSize: 15, fontWeight: '800' },
  error: { color: theme.colors.danger, fontSize: 15, lineHeight: 21 },
  added: { alignSelf: 'stretch', color: theme.colors.primaryText, backgroundColor: `${theme.colors.primarySoft}70`, borderRadius: 12, overflow: 'hidden', fontSize: 16, fontWeight: '700', padding: 12, textAlign: 'center' }, left: { textAlign: 'left' },
  card: { alignItems: 'center', gap: 6, paddingVertical: 22, paddingHorizontal: 16, borderRadius: 14, backgroundColor: theme.colors.surface }, cardTitle: { color: theme.colors.ink, fontSize: 19, fontWeight: '800' }, hint: { color: theme.colors.muted, fontSize: 15 },
  big: { height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary }, bigText: { color: theme.colors.white, fontSize: 18, fontWeight: '800' },
  dark: { flex: 1, backgroundColor: '#1D1D1D' }, darkBar: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 }, darkBack: { width: 32, minHeight: 48, alignItems: 'center', justifyContent: 'center' }, darkTitle: { color: theme.colors.white, fontSize: 19, fontWeight: '700' }, scan: { paddingTop: 70, paddingHorizontal: 24 }, scanHint: { color: theme.colors.white, fontSize: 17, textAlign: 'center', marginTop: 30 },
});
