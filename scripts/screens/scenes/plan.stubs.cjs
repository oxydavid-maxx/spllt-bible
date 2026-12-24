const join = require('./join.stubs.cjs');
module.exports = [join[0], join[3],
  [/storage\/mobileDatabase$/, `export const openQingmuRepository = () => ({ get: () => undefined });`],
  // Read up to today but for three days, as in the approved picture.
  [/services\/apiClient$/, `import { getReadingPlan } from '@app/src/ui/readingSession'; import { taipeiDate } from '@app/src/domain/gamificationV1';
    const NOT = ['01-14', '02-04']; export const createApiClient = () => ({ getProfile: async () => null, getReadingDays: async (from: string, to: string) => ({ days: getReadingPlan().days.filter((day: any) => day.date >= from && day.date <= to).map((day: any) => ({ taskDate: day.date, planId: getReadingPlan().planId, references: day.references, sourceRevision: 1, sourceDigest: '', status: day.date < taipeiDate() && !NOT.includes(day.date.slice(5)) ? 'COMPLETED' : 'UNREPORTED', revision: 1, canComplete: true })) }) });`],
];
