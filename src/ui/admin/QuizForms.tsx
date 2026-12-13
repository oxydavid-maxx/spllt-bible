import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { taipeiDate } from '../../domain/gamificationV1';
import { shortDateLabel, type QuizGroupMismatch } from '../../domain/quiz';
import { QuizApiError, type QuizFormDay } from '../../services/quizClient';
import { GroupPicker } from '../quiz/GroupPicker';
import { useMemberAccess } from '../quiz/accessStore';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { adminRowStyles } from './adminRowStyles';

/**
 * 答題表單 (光佑 2026-12-12): the teachers make a new Google Form every day, so an administrator pastes the day's
 * answer link here. The server reads the form at once, so a wrong link is refused on this page and not when the
 * members open the questions. Two weeks are listed, Monday to Saturday; there is no form on Sundays (a tester's list has them: 週日試答).
 * A form that renames a small group says so on its day's card, on every visit: each old name is answered with
 * 「改成」 or 先不改, and nothing is sent until 「確認對應」 sends the day's whole answer (光佑 2026-12-13 審查: a tap on
 * the list must not move people). An answer that took effect is shown and cannot be changed.
 */
export function QuizFormsEntry() {
  return <Pressable accessibilityRole="button" accessibilityLabel="答題表單" accessibilityHint="貼上每天的表單網址" onPress={() => router.push('/quiz-forms')} style={adminRowStyles.row}>
    <View style={adminRowStyles.text}>
      <Text style={adminRowStyles.title}>答題表單</Text>
      <Text style={adminRowStyles.note}>貼上每天的表單網址</Text>
    </View>
    <Text style={adminRowStyles.chevron}>›</Text>
  </Pressable>;
}

/** Testers only: walk through 加入竹科聖經 again on this account, to see what a new member sees. */
export function ReplayJoinEntry() {
  const access = useMemberAccess();
  const [failed, setFailed] = useState(false);
  const replay = async () => {
    if (!access.client) return;
    setFailed(false);
    try { access.accept(await access.client.replayJoin()); } catch { setFailed(true); }
  };
  return <Pressable accessibilityRole="button" accessibilityLabel="重看新人開頭" accessibilityHint="用這個帳號再走一次加入頁，測試用" onPress={() => { void replay(); }} style={adminRowStyles.row}>
    <View style={adminRowStyles.text}>
      <Text style={adminRowStyles.title}>重看新人開頭</Text>
      <Text style={adminRowStyles.note}>{failed ? '沒有成功，請檢查網路後再按一次。' : '用這個帳號再走一次加入頁，測試用。'}</Text>
    </View>
    <Text style={adminRowStyles.chevron}>›</Text>
  </Pressable>;
}

const shift = (date: string, days: number) => { const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10); };

export function formErrorText(reason: unknown): string {
  const code = reason instanceof QuizApiError ? reason.code : '';
  if (code === 'QUIZ_URL_INVALID') return '這不是表單的作答連結。請貼表單「傳送」給的連結。';
  if (code === 'QUIZ_FORM_UNREADABLE') return '讀得到這個連結，但裡面沒有選擇題。請確認是當天的答題表單。';
  if (code === 'QUIZ_NO_SUNDAY') return '週日沒有題目。';
  return '暫時連不上表單，請稍後再按一次。';
}

/** 「應許 (5 人) 新表單沒有這個名字」. */
export const mismatchLine = (item: { name: string; members: number }) => `${item.name} (${item.members} 人) 新表單沒有這個名字`;
export const GROUP_RENAME_APPLIED_TEXT = '這個對應已經生效，不能再改';
/** What is chosen on screen but not confirmed, by old name; a name not in it stands as saved. */
type RenameChoices = Record<string, string | null>;
const chosen = (item: QuizGroupMismatch, choices: RenameChoices | undefined) => choices && item.name in choices ? choices[item.name] : item.renameTo;
/** The day's whole answer as 「確認對應」 sends it: every name still open, changed or not. */
export function renameAnswers(mismatches: readonly QuizGroupMismatch[], choices: RenameChoices | undefined): Array<{ from: string; to: string | null }> {
  return mismatches.filter((item) => !item.applied).map((item) => ({ from: item.name, to: chosen(item, choices) }));
}
const renamesChanged = (mismatches: readonly QuizGroupMismatch[], choices: RenameChoices | undefined) => mismatches.some((item) => !item.applied && chosen(item, choices) !== item.renameTo);

export function QuizFormsPage() {
  const { client } = useMemberAccess();
  const [days, setDays] = useState<QuizFormDay[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // 組名對應 chosen but not confirmed, by day. The saved answers come with the list, so they are there on every visit.
  const [choices, setChoices] = useState<Record<string, RenameChoices>>({});
  // A pasted link that is not saved yet is not reloaded away by a downloaded update; nor is a choice not confirmed.
  useAutoUpdateHold(Object.values(drafts).some((draft) => draft.trim().length > 0), '表單連結還沒儲存');
  useAutoUpdateHold((days ?? []).some((day) => renamesChanged(day.groupMismatches, choices[day.date])), '組名對應還沒確認');
  const today = taipeiDate();
  const load = useCallback(() => {
    if (!client) return;
    setFailed(false);
    // From this week's Monday, two weeks.
    const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
    const monday = shift(today, weekday === 0 ? -6 : 1 - weekday);
    void client.listForms(monday, shift(monday, 13)).then(setDays).catch(() => setFailed(true));
  }, [client, today]);
  useEffect(load, [load]);

  const forget = (date: string) => setChoices((current) => { const { [date]: _gone, ...rest } = current; return rest; });
  const save = async (date: string) => {
    const url = drafts[date]?.trim();
    if (!client || !url || busy) return;
    setBusy(date); setErrors((current) => ({ ...current, [date]: '' }));
    try {
      await client.setForm(date, url);
      setDrafts((current) => ({ ...current, [date]: '' }));
      forget(date);
      load();
    } catch (reason) { setErrors((current) => ({ ...current, [date]: formErrorText(reason) })); } finally { setBusy(null); }
  };
  /** Only on screen: 「改成」 one of the form's groups, or null for 先不改. Sent by 「確認對應」. */
  const choose = (date: string, from: string, to: string | null) => setChoices((current) => ({ ...current, [date]: { ...current[date], [from]: to } }));
  /** 「確認對應」: the day's whole answer at once, then the list is read again so the screen shows what was saved. */
  const confirm = async (day: QuizFormDay) => {
    if (!client || busy) return;
    setBusy(day.date); setErrors((current) => ({ ...current, [day.date]: '' }));
    try {
      await client.setGroupRenames(day.date, renameAnswers(day.groupMismatches, choices[day.date]));
      forget(day.date);
      load();
    } catch (reason) {
      // Somebody else confirmed it and its day came: the choice here is dropped and the list shows what is in effect.
      if (reason instanceof QuizApiError && reason.code === 'GROUP_RENAME_APPLIED') { forget(day.date); load(); setErrors((current) => ({ ...current, [day.date]: GROUP_RENAME_APPLIED_TEXT })); }
      else setErrors((current) => ({ ...current, [day.date]: '沒有存到，請再按一次。' }));
    } finally { setBusy(null); }
  };
  const remove = async (date: string) => {
    if (!client || busy) return;
    setBusy(date);
    try { await client.removeForm(date); forget(date); load(); } catch (reason) { setErrors((current) => ({ ...current, [date]: formErrorText(reason) })); } finally { setBusy(null); }
  };

  return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
    <Text style={styles.note}>每天貼上當天表單的作答連結 (表單「傳送」給的那個)。貼好之後，大家的「答題」分頁就會出現題目。</Text>
    {failed ? <>
      <Text accessibilityRole="alert" style={styles.note}>暫時讀不到清單。</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="再試一次" onPress={load} style={styles.button}><Text style={styles.buttonText}>再試一次</Text></Pressable>
    </> : null}
    {days?.map((day) => <View key={day.date} style={[styles.card, day.date === today && styles.cardToday]}>
      <Text accessibilityRole="header" style={styles.date}>{`${shortDateLabel(day.date)}${day.date === today ? '　今天' : ''}`}</Text>
      {day.url ? <>
        <Text style={styles.set}>{`已經貼好：${day.title ?? '表單'}${day.questionCount === null ? '' : ` · ${day.questionCount} 題`}`}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`拿掉 ${shortDateLabel(day.date)} 的表單`} disabled={busy !== null} onPress={() => { void remove(day.date); }} style={styles.link}><Text style={styles.linkText}>拿掉，重新貼</Text></Pressable>
      </> : <>
        <TextInput
          accessibilityLabel={`${shortDateLabel(day.date)} 的表單連結`}
          value={drafts[day.date] ?? ''}
          onChangeText={(text) => setDrafts((current) => ({ ...current, [day.date]: text }))}
          editable={busy === null}
          placeholder="貼上表單的作答連結"
          placeholderTextColor={theme.colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={styles.input}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`儲存 ${shortDateLabel(day.date)} 的表單`}
          accessibilityState={{ disabled: !drafts[day.date]?.trim() || busy !== null, busy: busy === day.date }}
          disabled={!drafts[day.date]?.trim() || busy !== null}
          onPress={() => { void save(day.date); }}
          style={[styles.button, (!drafts[day.date]?.trim() || busy !== null) && styles.buttonOff]}
        ><Text style={styles.buttonText}>{busy === day.date ? '讀取表單中…' : '儲存'}</Text></Pressable>
      </>}
      {day.groupMismatches.map((item) => {
        if (item.applied) return <View key={item.name} style={styles.rename}>
          <Text style={styles.set}>{`${item.name} → ${item.renameTo ?? ''}`}</Text>
          <Text style={styles.note}>{GROUP_RENAME_APPLIED_TEXT}</Text>
        </View>;
        const to = chosen(item, choices[day.date]);
        return <View key={item.name} style={styles.rename}>
          <Text accessibilityRole="alert" style={styles.set}>{mismatchLine(item)}</Text>
          <Text style={styles.note}>{to !== item.renameTo ? `${to ? `要改成：${to}` : '要改回先不改'}。按「確認對應」才會存。`
            : to ? `${shortDateLabel(day.date)} 起改成：${to}` : '先不改：這些人到那天要自己到我的帳戶重選。要一起改，選新表單的哪一組：'}</Text>
          <GroupPicker value={to} options={day.groupOptions} onChange={(group) => choose(day.date, item.name, group)} disabled={busy !== null} />
          {to ? <Pressable accessibilityRole="button" accessibilityLabel={`${item.name} 先不改`} disabled={busy !== null} onPress={() => choose(day.date, item.name, null)} style={styles.link}><Text style={styles.linkText}>先不改</Text></Pressable> : null}
        </View>;
      })}
      {day.groupMismatches.some((item) => !item.applied) ? (() => {
        const off = busy !== null || !renamesChanged(day.groupMismatches, choices[day.date]);
        return <Pressable
          accessibilityRole="button"
          accessibilityLabel={`確認 ${shortDateLabel(day.date)} 的組名對應`}
          accessibilityHint="按了才會存，到表單那天生效"
          accessibilityState={{ disabled: off, busy: busy === day.date }}
          disabled={off}
          onPress={() => { void confirm(day); }}
          style={[styles.button, off && styles.buttonOff]}
        ><Text style={styles.buttonText}>確認對應</Text></Pressable>;
      })() : null}
      {errors[day.date] ? <Text accessibilityRole="alert" style={styles.error}>{errors[day.date]}</Text> : null}
    </View>)}
  </ScrollView>;
}

const styles = StyleSheet.create({
  page: { padding: theme.spacing.lg, gap: theme.spacing.md },
  note: { color: theme.colors.muted, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  card: { padding: theme.spacing.md, gap: theme.spacing.sm, borderRadius: theme.radius.card, backgroundColor: theme.colors.surface },
  cardToday: { borderWidth: 2, borderColor: theme.colors.primary },
  date: { color: theme.colors.ink, fontSize: theme.type.heading.size, fontWeight: '800' },
  set: { color: theme.colors.ink, fontSize: theme.type.body.size, lineHeight: theme.type.body.line },
  input: { minHeight: theme.control.tap, paddingHorizontal: theme.spacing.md, borderRadius: theme.radius.button, borderWidth: theme.control.hairline, borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surfaceMuted, color: theme.colors.ink, fontSize: theme.type.body.size },
  button: { minHeight: theme.control.tap, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.button, backgroundColor: theme.colors.primary },
  buttonOff: { opacity: 0.45 },
  buttonText: { color: theme.colors.white, fontSize: theme.type.body.size, fontWeight: '800' },
  rename: { gap: theme.spacing.xs, paddingTop: theme.spacing.sm, borderTopWidth: theme.control.hairline, borderTopColor: theme.colors.border },
  link: { minHeight: theme.control.tap, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: theme.colors.primary, fontSize: theme.type.label.size, fontWeight: '700' },
  error: { color: theme.colors.danger, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
});
