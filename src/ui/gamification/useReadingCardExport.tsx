import { useCallback, useEffect, useRef, useState } from 'react';
import { taipeiDate } from '../../domain/gamificationV1';
import { buildReadingCardHtml, readingCardFileName, type ReadingCardScope } from '../../domain/readingCard';
import { getAuthSnapshot, isCurrentAuthSession } from '../../services/authSession';
import { loadReadingCardSnapshot } from '../../services/readingCardSnapshot';
import { shareReadingCard } from '../readingCardShare';
import { getReadingPlan } from '../readingSession';
import { ReadingCardExportSheet } from './ReadingCardExportSheet';

/** 匯出讀經卡 from 我的枝子: this phone's own record of the days read, and nothing of the 靈修 (光佑 2026-12-24). */
export function useReadingCardExport(today: string): { open: () => void; sheet: React.ReactElement } {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef<object | null>(null);
  const close = useCallback(() => { asked.current = null; setVisible(false); setBusy(false); }, []);
  useEffect(() => () => { asked.current = null; }, []);
  const share = async (scope: ReadingCardScope) => {
    const { session, profile, epoch } = getAuthSnapshot();
    if (!session || asked.current) return;
    const request = {}; asked.current = request;
    const owns = () => asked.current === request && isCurrentAuthSession(session) && getAuthSnapshot().epoch === epoch;
    setBusy(true); setError(null);
    try {
      const days = (await loadReadingCardSnapshot(session.memberId, getReadingPlan())).map((day) => ({ ...day, devoted: false }));
      if (!owns()) return;
      const memberName = profile?.memberId === session.memberId ? profile.displayName : null;
      if (!memberName) throw new Error('目前沒有你的名字，請稍後重試。');
      const card = { today: taipeiDate(), memberName, scope };
      await shareReadingCard(buildReadingCardHtml({ ...card, days }), readingCardFileName(card), owns);
      if (owns()) setVisible(false);
    } catch (reason) { if (owns()) setError(reason instanceof Error ? reason.message : '產生讀經卡失敗，請重試。'); }
    finally { if (owns()) { asked.current = null; setBusy(false); } }
  };
  return { open: () => { setError(null); setVisible(true); }, sheet: <ReadingCardExportSheet visible={visible} today={today} busy={busy} error={error} onExport={(scope) => { void share(scope); }} onClose={close} /> };
}
