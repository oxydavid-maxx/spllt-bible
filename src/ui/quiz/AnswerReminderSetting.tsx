import { useEffect, useState } from 'react';
import type { QuizClient } from '../../services/quizClient';
import { SettingSwitch } from '../SettingRows';
import { useAccessSnapshot, useQuizClient } from './accessStore';

/** 答題提醒 (光佑 2026-12-24): told once when the day's form opens after I have read. On unless turned off; kept by the server, which sends it. */
export function AnswerReminderSetting() {
  const { access } = useAccessSnapshot();
  const client = useQuizClient();
  const [kept, setKept] = useState<{ client: QuizClient; on: boolean; failed: boolean } | null>(null);
  useEffect(() => {
    if (!access.quiz || !client) return;
    let current = true;
    client.getAnswerReminder().then((on) => { if (current) setKept({ client, on, failed: false }); }, () => undefined);
    return () => { current = false; };
  }, [access.quiz, client]);
  if (!access.quiz || !client || kept?.client !== client) return null;
  const change = (on: boolean) => {
    setKept({ client, on, failed: false });
    client.saveAnswerReminder(on).catch(() => setKept((now) => now?.client === client ? { client, on: !on, failed: true } : now));
  };
  return <SettingSwitch icon="pencil-outline" title="答題提醒" detail={kept.failed ? '沒有存到，請再按一次' : '讀完了，題目一開放就提醒你'} on={kept.on} onChange={change} />;
}
