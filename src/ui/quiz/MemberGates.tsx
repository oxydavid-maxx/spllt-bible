import { CongregationGate } from '../congregation/CongregationGate';
import { readingOnly } from '../../domain/quiz';
import { InviteSheet } from './InviteSheet';
import { JoinGate } from './JoinGate';
import { OwnNameGate } from './NameSetting';
import { useMemberAccess } from './accessStore';

/**
 * The questions a member is asked before the app (root layout). A new member fills 加入竹科聖經 first (光佑
 * 2026-12-12); 青年/主堂 is asked once they have the tabs it matters for, so a member reading without the invitation
 * code is not asked where they meet. Accounts from before go straight to the 青年/主堂 gate, as always.
 * Nothing shows until the server has said which it is, so a new member never sees the wrong question first; when
 * it cannot be read, the app carries on as it always did.
 */
export function MemberGates() {
  const { access, status } = useMemberAccess();
  // `unreadable`: a member who just signed in and whose access never arrived; the tab bar's place offers 再試一次.
  if (status === 'idle' || status === 'loading' || status === 'unreadable') return null;
  if (access.joinState === 'pending') return <JoinGate />;
  if (readingOnly(access)) return <InviteSheet />;
  return <><CongregationGate /><OwnNameGate /></>;
}
