import { createRoot } from 'react-dom/client';
import { View } from 'react-native';
import { PeopleList } from '@app/src/ui/gamification/PeopleList';
import { ScoreProfile } from '@app/src/ui/gamification/ScoreProfile';

const months = ['2026-10', '2026-11', '2026-12'].map((month, i) => ({ month, earnedPoints: [20, 16, 11][i] }));
const profile = { memberId: 'b', displayName: '小華', earnedTotal: 47, band: null, months, permissions: { canEditTarget: false, canRedeem: false }, chart: undefined };
createRoot(document.getElementById('root')!).render(<View style={{ padding: 12, gap: 24 }}>
  <PeopleList people={[['a', '小明', 52], ['b', '小華', 47], ['c', '小美', 31]].map(([memberId, displayName, earnedTotal]) => ({ memberId, displayName, earnedTotal, rank: null })) as never} onSelect={() => undefined} />
  <ScoreProfile profile={profile as never} />
</View>);
