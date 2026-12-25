/** The words for my name and small group on 我的帳戶, kept apart from the components so they can be checked. */

export function groupRow(setting: { identity: { group: string | null }; stale: boolean }): { value: string; action: '改' | '選' | '重選'; warn: boolean } {
  const group = setting.identity.group;
  if (!group) return { value: '還沒選', action: '選', warn: false };
  return setting.stale ? { value: `${group} · 請重選`, action: '重選', warn: true } : { value: group, action: '改', warn: false };
}

export const GROUP_SAVE_FAILED = '沒有存到，請再按一次';

/** 改名字 (光佑 2026-12-14): said in the panel before saving. */
/** 同小組同名 (光佑 2026-12-25): the form tells people apart by name and small group alone. */
export const takenChoice = (name: string, group: string | null, signIn: () => void, tellApart: () => void) => ({
  title: `${group ?? '這個小組'}已經有一位「${name}」`, body: '你以前用別的 Google 或 Apple 帳號登入過嗎？用原本的帳號登入，分數都還在。',
  primary: '用原本的帳號登入', onPrimary: signIn, secondary: '不是同一個人', onSecondary: tellApart,
});
export const tellApart = (name: string) => `請在名字後面加幾個字，老師才分得出來，例如「${name} (竹北)」。`;
/** The same, in one line under a field. */
export const takenLine = (name: string, group: string | null): string => { const { title, body } = takenChoice(name, group, () => undefined, () => undefined); return `${title}。${body}不是同一個人的話，${tellApart(name)}`; };
export const NAME_CHANGE_NOTE = '名字六個月只能改一次，改了要等六個月才能再改。';
/** After a change: 「2027/6/15 以後才能再改」. */
export function nameTooSoon(from: string | null): string {
  if (!from) return '名字六個月只能改一次';
  const [year, month, day] = from.split('-').map(Number);
  return `${year}/${month}/${day} 以後才能再改`;
}
