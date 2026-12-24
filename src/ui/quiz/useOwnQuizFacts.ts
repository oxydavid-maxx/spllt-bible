import { useEffect, useState } from 'react';
import { taipeiDate } from '../../domain/gamificationV1';
import type { QuizClient } from '../../services/quizClient';
import { useAccessSnapshot, useQuizClient } from './accessStore';

/** 我的帳戶: my small group, and the 2026 points kept for the paper exchange (光佑 2026-12-24: 「摺起來，不要拿掉」). Null: not known, or not a member with 答題. */
export function useOwnQuizFacts(): { group: string | null; points2026: number | null } {
  const { access } = useAccessSnapshot();
  const client = useQuizClient();
  const [facts, setFacts] = useState<{ client: QuizClient; group: string | null; points2026: number | null } | null>(null);
  useEffect(() => {
    if (!access.quiz || !client) return;
    let current = true;
    client.getPoints(taipeiDate().slice(0, 7)).then((view) => { if (current) setFacts({ client, group: view.group, points2026: view.points2026 }); }, () => undefined);
    return () => { current = false; };
  }, [access.quiz, client]);
  return facts && facts.client === client && access.quiz ? facts : { group: null, points2026: null };
}
