// 整份讀經計畫 (第十七版 b12, b14): --scene plan --height 844
import { createRoot } from 'react-dom/client';
import { ReadingPlanSheet } from '@app/src/ui/ReadingPlanSheet';
const quizDays = { '2026-12-21': { status: 'answered', score: 8 }, '2026-12-22': { status: 'answered', score: 11 }, '2026-12-23': { status: 'open', score: null }, '2026-12-24': { status: 'answered', score: 8 } } as const;
createRoot(document.getElementById('root')!).render(<ReadingPlanSheet visible onClose={() => undefined} onSelectDate={() => undefined} quizDays={quizDays} />);
