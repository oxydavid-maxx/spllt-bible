import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput } from 'react-native';
import type { QuizIdentitySetting } from '../../domain/quiz';
import { SettingRow } from '../SettingRows';
import { ActionSheet } from '../gamification/ActionSheet';
import { theme } from '../Theme';
import { useAutoUpdateHold } from '../useAutoUpdateHold';
import { useAccessSnapshot, useQuizClient } from './accessStore';
import { NAME_CHANGE_NOTE, nameTooSoon, takenLine } from './quizModel';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useAuthSnapshot } from '../../services/authSession';
import { ChoiceSheet } from '../ChoiceSheet';
import { PanelModal } from '../PanelModal';

/**
 * The panel a name is changed in: from 我的帳戶, and when everybody is asked once for their own name (`first`: that change is
 * not the one in six months). It says before saving that the whole of it changes (光佑 2026-12-25「前面的名字是不是整體都要換掉」).
 */
export function NamePanel({ setting, first = false, onSaved, onClose }: { setting: QuizIdentitySetting; first?: boolean; onSaved: (next: QuizIdentitySetting) => void; onClose: () => void }) {
  const client = useQuizClient();
  const [name, setName] = useState(setting.identity.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 「存」 asks once more: a name is kept for six months (a typo can still be fixed the same day).
  const [confirming, setConfirming] = useState(false);
  // Typing a name: a downloaded update waits for it.
  useAutoUpdateHold(true, '正在改名字');
  const wanted = name.trim(), group = setting.identity.group;
  const save = async () => {
    if (!client || saving || !wanted) return;
    setSaving(true); setError(null);
    try { onSaved(await client.saveName(wanted)); onClose(); } catch (failure) {
      const code = (failure as { code?: unknown } | null)?.code;
      if (code === 'NAME_CHANGE_TOO_SOON') {
        // Changed on another phone meanwhile: read the day it may change again and say it.
        const fresh = await client.getIdentity().catch(() => null);
        if (fresh) onSaved(fresh);
        setError(nameTooSoon(fresh?.nameChangeFrom ?? null));
      } else if (code === 'NAME_TAKEN') setError(takenLine(wanted, group));
      else setError('沒有存到，請再按一次');
      setConfirming(false);
    } finally { setSaving(false); }
  };
  const same = !wanted || wanted === setting.identity.name;
  return <ActionSheet visible title="我的名字" onClose={() => { if (!saving) onClose(); }} dismissOnOutsideTap={!saving}>
    <Text style={styles.note}>{first ? '讀經登記和答題分數都用這個名字，請寫本名。這次改，不算進六個月改一次。' : NAME_CHANGE_NOTE}</Text>
    <TextInput testID="name-input" accessibilityLabel="真實姓名" value={name} onChangeText={(text) => { setName(text); setError(null); setConfirming(false); }} editable={!saving && !confirming} maxLength={40} returnKeyType="done" style={styles.input} />
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {confirming ? <>
      <Text accessibilityRole="alert" style={styles.confirm}>{`以前用「${setting.identity.name}」答的分數，會一起算到「${wanted}」。\n以後在 LINE 填表單，也請寫「${wanted}」。${first ? '' : '\n改了六個月內不能再改。'}`}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="確定改名字" accessibilityState={{ busy: saving }} disabled={saving} onPress={() => { void save(); }} style={styles.submit}>
        <Text style={styles.submitText}>{saving ? '存檔中…' : '整個換成新名字'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="再想想" disabled={saving} onPress={() => setConfirming(false)} style={styles.back}><Text style={styles.backText}>再想想</Text></Pressable>
    </> : <Pressable accessibilityRole="button" accessibilityLabel="存名字" accessibilityState={{ disabled: same }} disabled={same} onPress={() => setConfirming(true)} style={[styles.submit, same && styles.submitOff]}>
      <Text style={[styles.submitText, same && styles.submitTextOff]}>存</Text>
    </Pressable>}
  </ActionSheet>;
}

/**
 * 我的帳戶 → 「我的名字 光佑」 and 「改」 (光佑 2026-12-14), next to 我的小組. The name the form and the app show.
 * Once in six months: the panel says so before saving, and after a change the row says from when it can change again.
 */
export function NameSetting() {
  const { access } = useAccessSnapshot();
  const client = useQuizClient();
  const [setting, setSetting] = useState<QuizIdentitySetting | null>(null);
  const [open, setOpen] = useState(false);
  const on = access.quiz && client !== null;
  const load = useCallback(() => {
    if (!on || !client) return;
    let current = true;
    void client.getIdentity().then((value) => { if (current) setSetting(value); }).catch(() => undefined);
    return () => { current = false; };
  }, [on, client]);
  useEffect(load, [load]);
  if (!on || !setting) return null;
  const locked = setting.nameChangeFrom ?? null;
  return <>
    <SettingRow testID="account-name" icon="account-outline" title="名字" detail={locked ? `${setting.identity.name}・${nameTooSoon(locked)}` : setting.identity.name} label={`我的名字 ${setting.identity.name}${locked ? '' : '，改'}`} onPress={locked ? undefined : () => setOpen(true)} />
    {open ? <NamePanel setting={setting} onSaved={setSetting} onClose={() => setOpen(false)} /> : null}
  </>;
}

// Asked once each time the app runs, until answered.
const askedHere = new Set<string>();
/** 真實姓名, asked once of everybody already here (光佑 2026-12-25). A server from before never says false, and nothing is asked. */
export function OwnNameGate() {
  const { access } = useAccessSnapshot();
  const client = useQuizClient();
  const auth = useAuthSnapshot(), memberId = auth.status === 'signed-in' ? auth.session?.memberId ?? null : null;
  const [setting, setSetting] = useState<QuizIdentitySetting | null>(null);
  const [step, setStep] = useState<'ask' | 'between' | 'change'>('ask');
  useEffect(() => {
    setSetting(null); setStep('ask');
    if (!access.quiz || !client || !memberId || askedHere.has(memberId)) return;
    let current = true;
    void client.getIdentity().then((value) => { if (current && value.nameConfirmed === false && value.identity.name) setSetting(value); }).catch(() => undefined);
    return () => { current = false; };
  }, [access.quiz, client, memberId]);
  const done = () => { if (memberId) askedHere.add(memberId); setSetting(null); };
  if (!setting || step === 'between') return null;
  if (step === 'change') return <NamePanel first setting={setting} onSaved={() => undefined} onClose={done} />;
  return <PanelModal visible transparent animationType="fade" onRequestClose={done}><SafeAreaProvider><ChoiceSheet onClose={() => undefined} choice={{
    title: `「${setting.identity.name}」是你的真實姓名嗎？`, body: '讀經登記和答題分數都用這個名字，請用本名。',
    primary: '對，是我的名字', onPrimary: () => { void client?.saveName(setting.identity.name).catch(() => undefined); done(); },
    secondary: '改成真實姓名', onSecondary: () => { setStep('between'); setTimeout(() => setStep('change'), 350); }, // an iPhone shows one panel after the other has gone
  }} /></SafeAreaProvider></PanelModal>;
}

const styles = StyleSheet.create({
  note: { color: theme.colors.muted, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  input: { minHeight: theme.control.cta, paddingHorizontal: theme.spacing.lg, borderRadius: theme.radius.button, borderWidth: 2, borderColor: theme.colors.primary, backgroundColor: theme.colors.surfaceMuted, color: theme.colors.ink, fontSize: theme.type.title.size },
  error: { color: theme.colors.danger, fontSize: theme.type.label.size, lineHeight: theme.type.label.line },
  submit: { minHeight: theme.control.cta, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.button, backgroundColor: theme.colors.primaryFill },
  submitOff: { backgroundColor: theme.colors.border },
  submitText: { color: theme.colors.white, fontSize: theme.type.heading.size, fontWeight: '800' },
  submitTextOff: { color: theme.colors.muted },
  confirm: { color: theme.colors.ink, fontSize: theme.type.body.size, lineHeight: theme.type.body.line, fontWeight: '700' },
  back: { minHeight: theme.control.cta, alignItems: 'center', justifyContent: 'center' },
  backText: { color: theme.colors.primaryText, fontSize: theme.type.heading.size, fontWeight: '700' },
});
