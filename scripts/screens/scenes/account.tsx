// 我的帳戶, 個人資料, 好友 and the sheet, side by side at the approved width: --scene account --width 1600 --height 900
import { createRoot } from 'react-dom/client';
import { View } from 'react-native';
import AccountScreen from '@app/app/account';
import ProfileScreen from '@app/app/profile';
import { ChoiceSheet } from '@app/src/ui/ChoiceSheet';
import { PageHeader } from '@app/src/ui/PageHeader';
import { PeopleList } from '@app/src/ui/gamification/PeopleList';

const people = [['a', '陳家安', 402], ['b', '林以諾', 377], ['c', '張恩慈', 298]].map(([memberId, displayName, earnedTotal]) => ({ memberId, displayName, earnedTotal, rank: null })) as never;
const frame = { width: 390, height: 900, overflow: 'hidden' as const };
const root = document.getElementById('root')!; root.style.width = '1600px';
createRoot(root).render(<View style={{ flexDirection: 'row', gap: 10 }}>
  <View style={frame}><AccountScreen /></View>
  <View style={frame}><ProfileScreen /></View>
  <View style={frame}><PageHeader title="好友" onBack={() => undefined} /><View style={{ flex: 1, padding: 12, backgroundColor: '#F2F4F6' }}><PeopleList people={people} scores={{ a: 402, b: 377, c: 298 }} onSelect={() => undefined} /></View></View>
  <View style={frame}><ChoiceSheet choice={{ title: '移除林以諾？', body: '你們會看不到對方的積分。', primary: '移除好友', danger: true, secondary: '取消' }} onClose={() => undefined} /></View>
</View>);
