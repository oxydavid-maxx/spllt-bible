import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { subscribeAppActive } from '../../services/appVisibility';
import { runtimeConfig } from '../../config/runtime';
import { registerAuthLifecycleListener, useAuthSnapshot } from '../../services/authSession';
import { createQuizClient, type QuizClient } from '../../services/quizClient';
import { failedAccessStatus, LEGACY_ACCESS, readMemberAccess, type AccessStatus, type MemberAccess } from '../../domain/quiz';
export type { AccessStatus };

/**
 * What the signed-in member sees (光佑 2026-12-12): which tabs, 答題, the 加入 screen, the testers' switch. Shared by
 * the tab bar, the root layout and the account page. Read on sign-in and each return to the foreground; never polled.
 *
 * Until the first answer the phone uses what it last saw of this member, and with nothing seen, the app as it
 * always was (three tabs). A failed read keeps what is shown: nobody loses a tab to a bad connection.
 *
 * One case is different (`unreadable`): the member signed in just now, on this phone, and the server never said
 * what they see. They may be a new member who belongs at the 加入 screen, for whom the three tabs would only show
 * refusals. So the app shows the reader and a line to try again, not the three tabs. An account that was already
 * signed in before (a restored session) is an account from before, and keeps the app as it always was.
 */
export interface AccessSnapshot { key: string | null; status: AccessStatus; access: MemberAccess; waiting: boolean; }


// Members who signed in during this run of the app (not restored from the phone's saved session).
const signedInHere = new Set<string>();
let listening = false;
function listenForSignIn(): void {
  if (listening) return;
  listening = true;
  registerAuthLifecycleListener((change) => {
    // A session of the same member replaced by a newer one (the credential upgrade) is not a sign-in.
    if ((change.reason === 'session-start' || change.reason === 'session-switch') && change.current && change.previous?.memberId !== change.current.memberId) signedInHere.add(change.current.memberId);
  });
}

const IDLE: AccessSnapshot = Object.freeze({ key: null, status: 'idle', access: LEGACY_ACCESS, waiting: false });
let snapshot: AccessSnapshot = IDLE;
let generation = 0;
let pending: string | null = null;
/** The key whose access is known, from the server or from what this phone remembered. */
let known: string | null = null;
const listeners = new Set<() => void>();
const publish = (next: AccessSnapshot) => { snapshot = Object.freeze(next); listeners.forEach((listener) => listener()); };

/** For tests: forget the member. */
export function resetAccessStore(): void { generation++; pending = null; snapshot = IDLE; known = null; signedInHere.clear(); if (retryTimer) clearTimeout(retryTimer); retryTimer = null; listeners.forEach((listener) => listener()); }

const KEY_PREFIX = 'qingmu.access.v1.';
// SecureStore keys take only alphanumerics, '.', '-' and '_'; member IDs include ':' (same rule as congregationMemory).
const storeKey = (memberId: string) => `${KEY_PREFIX}${Array.from(memberId, (character) => character.codePointAt(0)!.toString(16)).join('_')}`;
async function recall(memberId: string): Promise<MemberAccess | null> {
  try {
    const SecureStore = await import('expo-secure-store');
    const value = await SecureStore.getItemAsync(storeKey(memberId));
    return value ? readMemberAccess(JSON.parse(value)) : null;
  } catch { return null; }
}
async function remember(memberId: string, access: MemberAccess): Promise<void> {
  try {
    const SecureStore = await import('expo-secure-store');
    await SecureStore.setItemAsync(storeKey(memberId), JSON.stringify(access));
  } catch { /* A phone that cannot remember shows three tabs until the server answers. */ }
}

type Client = Pick<QuizClient, 'getAccess' | 'isWaiting'>;

// A read that timed out or found no network is asked again, 2 s, 5 s and then 15 s later, before it counts as failed:
// right after a launch the first answer can take longer than the deadline (iOS flow 44-quiz, run 48994447467, where
// one failed read left a tester with three tabs until the next return to the app). Bounded, never a poll.
const RETRY_DELAYS_MS = [2000, 5000, 15000];
let retryTimer: ReturnType<typeof setTimeout> | null = null;
const retryable = (reason: unknown) => typeof reason === 'object' && reason !== null && (reason as { retryable?: unknown }).retryable === true;

function load(key: string, memberId: string, client: Client, revision: number | null, attempt = 0): void {
  if (attempt === 0 && (pending === `${key}|${revision}` || (revision === null && snapshot.key === key && snapshot.status !== 'idle'))) return;
  if (retryTimer) clearTimeout(retryTimer); retryTimer = null;
  const request = ++generation; pending = `${key}|${revision}`;
  const first = snapshot.key !== key;
  if (first) publish({ key, status: 'loading', access: LEGACY_ACCESS, waiting: false });
  void (async () => {
    if (first) {
      const seen = await recall(memberId);
      if (seen && generation === request && snapshot.key === key && snapshot.status === 'loading') { known = key; publish({ ...snapshot, access: seen }); }
    }
    try {
      const access = await client.getAccess();
      // The red dot: one small read, only for a member who has the tab.
      const waiting = access.quiz ? await client.isWaiting().catch(() => snapshot.key === key && snapshot.waiting) : false;
      if (generation !== request || snapshot.key !== key) return;
      known = key;
      publish({ key, status: 'ready', access, waiting });
      void remember(memberId, access);
    } catch (reason) {
      if (generation !== request || snapshot.key !== key) return;
      const delay = RETRY_DELAYS_MS[attempt];
      if (delay !== undefined && retryable(reason)) {
        retryTimer = setTimeout(() => { retryTimer = null; if (generation === request && snapshot.key === key) load(key, memberId, client, revision, attempt + 1); }, delay);
        return;
      }
      publish({ ...snapshot, status: failedAccessStatus(snapshot.status, known === key, signedInHere.has(memberId)) });
    } finally { if (generation === request && !retryTimer) pending = null; }
  })();
}

export interface AccessBinding extends AccessSnapshot {
  /** The server just answered with the member's access (加入, the code): show it at once. */
  accept(access: MemberAccess): void;
  /** Today's questions were answered, or are known to be waiting. */
  setWaiting(waiting: boolean): void;
  /** Read again now. */
  refresh(): void;
  client: QuizClient | null;
}

/** The app's side of server/quiz.ts for the signed-in member; null when nobody is signed in. */
export function useQuizClient(): QuizClient | null {
  const auth = useAuthSnapshot();
  const session = auth.status === 'signed-in' ? auth.session : null;
  return useMemo(() => session ? createQuizClient({
    baseUrl: runtimeConfig({ QINGMU_API_BASE_URL: process.env.EXPO_PUBLIC_QINGMU_API_BASE_URL }).apiBaseUrl,
    token: session.sessionToken, memberId: session.memberId,
  }) : null, [session?.memberId, session?.sessionToken]);
}

/**
 * Only reads what is known of the signed-in member; asks the server nothing and listens to nothing else. For a
 * screen inside the tabs (the 積分 page, the account page): the tab bar, always mounted, keeps the answer fresh.
 */
export function useAccessSnapshot(): AccessSnapshot {
  const auth = useAuthSnapshot();
  const session = auth.status === 'signed-in' ? auth.session : null;
  const key = session ? `${session.memberId}:${session.sessionToken}` : null;
  const current = useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => snapshot, () => snapshot);
  return key && current.key === key ? current : { ...IDLE, key };
}

let refreshes = 0;
export function useMemberAccess(): AccessBinding {
  const auth = useAuthSnapshot();
  const session = auth.status === 'signed-in' ? auth.session : null;
  const key = session ? `${session.memberId}:${session.sessionToken}` : null;
  const client = useQuizClient();
  const mine = useAccessSnapshot();
  // Before anyone signs in: the listener must already be there when they do.
  useEffect(listenForSignIn, []);
  useEffect(() => {
    if (!key || !client || !session) return;
    load(key, session.memberId, client, null);
    return subscribeAppActive((revision) => load(key, session.memberId, client, revision));
  }, [key, client]);
  return {
    ...mine,
    client,
    accept(access) {
      if (!key || !session) return;
      generation++; pending = null; known = key;
      publish({ key, status: 'ready', access, waiting: access.quiz ? snapshot.key === key && snapshot.waiting : false });
      void remember(session.memberId, access);
      // The dot for a member who just got the tab.
      if (access.quiz && client) load(key, session.memberId, client, -(++refreshes));
    },
    setWaiting(waiting) { if (key && snapshot.key === key && snapshot.waiting !== waiting) publish({ ...snapshot, waiting }); },
    refresh() { if (key && client && session) load(key, session.memberId, client, -(++refreshes)); },
  };
}
