import { useState } from 'react';
import { getAuthSnapshot } from '../../services/authSession';
import { forgetScorePage } from '../../services/scorePages';
import { SettingRow } from '../SettingRows';
import { forgetFreshScore } from './freshScore';
import { useAccessSnapshot, useQuizClient } from './accessStore';

/** 再答一次 (光佑 2026-12-24「測試人員選項也要有」): testers only, today only, gone from 2027. */
export function RetakeRow({ today }: { today: string }) {
  const { access } = useAccessSnapshot();
  const client = useQuizClient();
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  if (!access.tester || !access.quiz || !client || today >= '2027-01-01') return null;
  const retake = () => {
    if (state === 'busy') return;
    setState('busy');
    // The kept score page goes first: the server may have opened the day although its answer never arrived.
    const member = getAuthSnapshot().session?.memberId ?? '';
    void forgetScorePage(member, today).then(() => client.retakeToday()).then((day) => { forgetFreshScore(member, day.date); return forgetScorePage(member, day.date); }).then(() => setState('done'), () => setState('failed'));
  };
  return <SettingRow testID="quiz-retake" icon="pen" title="再答一次今天的題目" onPress={retake}
    detail={state === 'done' ? '好了，回讀經頁按「答題」' : state === 'busy' ? '正在清掉今天的分數…' : state === 'failed' ? '沒有成功，請選好小組、連上網路再按一次' : '今天的分數會清掉重算'} />;
}
