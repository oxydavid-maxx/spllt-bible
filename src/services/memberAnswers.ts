/** Whether the signed-in member has 答題: the access store knows, and the morning reminder's title asks. */
let read = (): boolean => false;
export function tellMemberAnswers(answer: () => boolean): void { read = answer; }
export const memberAnswers = (): boolean => read();
