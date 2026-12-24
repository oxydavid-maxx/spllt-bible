/** The words for my name and small group on 我的帳戶, kept apart from the components so they can be checked. */

export function groupRow(setting: { identity: { group: string | null }; stale: boolean }): { value: string; action: '改' | '選' | '重選'; warn: boolean } {
  const group = setting.identity.group;
  if (!group) return { value: '還沒選', action: '選', warn: false };
  return setting.stale ? { value: `${group} · 請重選`, action: '重選', warn: true } : { value: group, action: '改', warn: false };
}

export const GROUP_SAVE_FAILED = '沒有存到，請再按一次';

/** 改名字 (光佑 2026-12-14): said in the panel before saving. */
export const NAME_CHANGE_NOTE = '名字六個月只能改一次，改了要等六個月才能再改。';
/** After a change: 「2027/6/15 以後才能再改」. */
export function nameTooSoon(from: string | null): string {
  if (!from) return '名字六個月只能改一次';
  const [year, month, day] = from.split('-').map(Number);
  return `${year}/${month}/${day} 以後才能再改`;
}
