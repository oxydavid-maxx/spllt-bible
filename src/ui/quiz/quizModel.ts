import { shortDateLabel, type QuizDayView, type QuizResultView, type QuizWeekView } from '../../domain/quiz';

/** The words on the 答題 page (光佑 2026-12-12, mock t1–t3), kept apart from the components so they can be checked. */

export const todayLabel = (date: string) => `今天·${shortDateLabel(date)}`;

/** 「歷代志上22-24 ；提摩太後書3 · 10 題」: the form's own description, then how many questions. */
export function scopeLine(day: Pick<QuizDayView, 'scope' | 'questions'>): string {
  return [day.scope.trim(), `${day.questions.length} 題`].filter(Boolean).join(' · ');
}

export const identityLabel = (identity: QuizDayView['identity']) => identity.group ? `${identity.name} · ${identity.group}` : '選小組';

export const pickedLine = (picked: number, total: number) => `已選 ${picked} / ${total} 題`;

/**
 * 送出 sends at once when every question is answered. With some left, the first tap says how many and the second
 * sends: the form itself does not require every question, so the app does not either. After a failed send it is 重送.
 */
export function submitLabel(state: { picked: number; total: number; confirming: boolean; sending: boolean; failed: boolean }): string {
  if (state.sending) return '送出中…';
  if (state.confirming && state.picked < state.total) return `還有 ${state.total - state.picked} 題沒選，仍要送出`;
  return state.failed ? '重送' : '送出';
}

export const SUBMIT_FAILED = '沒有送出去，你選的答案都還在，請再按一次「重送」。';
export const SCORE_PENDING = '已經送到教會的表單了，分數還沒讀到。';

/** The full mark is the form's (10, 20, …); nothing here assumes one. */
export function scoreLine(result: QuizResultView): { score: string; outOf: string } | null {
  return result.score === null || result.maxScore === null ? null : { score: String(result.score), outOf: `/ ${result.maxScore} 分` };
}

export function wrongHeading(result: QuizResultView): string {
  return result.wrong.length > 0 ? `答錯 ${result.wrong.length} 題` : '';
}

export function othersLine(result: QuizResultView): string {
  if (result.score === null) return '';
  const right = result.questionCount - result.wrong.length;
  if (result.wrong.length === 0) return `${result.questionCount} 題都答對了`;
  return right > 0 ? `其他 ${right} 題都答對了` : '';
}

export const weekLine = (week: QuizWeekView) => `這週你答了 ${week.answeredDays} / ${week.formDays} 天 · ${week.score} 分`;

export function weekDayLine(day: QuizWeekView['days'][number]): string {
  const label = shortDateLabel(day.date);
  if (!day.hasForm) return `${label}　沒有題目`;
  if (!day.answered) return `${label}　沒有答`;
  return day.score === null || day.maxScore === null ? `${label}　已送出` : `${label}　${day.score} / ${day.maxScore} 分`;
}
