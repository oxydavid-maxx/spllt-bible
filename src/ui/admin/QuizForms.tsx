import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { taipeiDate } from '../../domain/gamificationV1';
import { shortDateLabel } from '../../domain/quiz';
import { QuizApiError, type QuizFormDay } from '../../services/quizClient';
import { useMemberAccess } from '../quiz/accessStore';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { adminRowStyles } from './adminRowStyles';

/**
 * 答題表單 (光佑 2026-12-12): the teachers make a new Google Form every day, so an administrator pastes the day's
 * answer link here. The server reads the form at once, so a wrong link is refused on this page and not when the
 * members open the questions. Two weeks are listed, Monday to Saturday; there is no form on Sundays.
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

export function QuizFormsPage() {
  const { client } = useMemberAccess();
  const [days, setDays] = useState<QuizFormDay[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // A pasted link that is not saved yet is not reloaded away by a downloaded update.
  useAutoUpdateHold(Object.values(drafts).some((draft) => draft.trim().length > 0), '表單連結還沒儲存');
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

  const save = async (date: string) => {
    const url = drafts[date]?.trim();
    if (!client || !url || busy) return;
    setBusy(date); setErrors((current) => ({ ...current, [date]: '' }));
    try {
      await client.setForm(date, url);
      setDrafts((current) => ({ ...current, [date]: '' }));
      load();
    } catch (reason) { setErrors((current) => ({ ...current, [date]: formErrorText(reason) })); } finally { setBusy(null); }
  };
  const remove = async (date: string) => {
    if (!client || busy) return;
    setBusy(date);
    try { await client.removeForm(date); load(); } catch (reason) { setErrors((current) => ({ ...current, [date]: formErrorText(reason) })); } finally { setBusy(null); }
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
  link: { minHeight: theme.control.tap, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: theme.colors.primary, fontSize: theme.type.label.size, fontWeight: '700' },
  error: { color: theme.colors.danger, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
});
