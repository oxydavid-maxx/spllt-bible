import { createRoot } from 'react-dom/client';
import { AccountSurface } from '@app/src/ui/accountSurfaceComponent';
import { ListenCompletionSetting } from '@app/src/ui/ListenCompletionSetting';
import { NameSetting } from '@app/src/ui/quiz/NameSetting';
import { SmallGroupSetting } from '@app/src/ui/quiz/SmallGroupSetting';
createRoot(document.getElementById('root')!).render(<AccountSurface afterReminders={<ListenCompletionSetting />} afterCongregation={<><SmallGroupSetting /><NameSetting /></>} />);
