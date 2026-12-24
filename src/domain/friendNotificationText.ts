/**
 * The words of the "someone added you" notification. The same on both platforms: Android shows them from the
 * app (friendPush.ts presentFriendAddedNotification), and for iOS the server puts them in the APNs alert
 * (server/friendPush.ts), because the system, not the app, shows an iOS alert.
 */
export function friendAddedNotificationText(friendName: string): { title: string; body: string } {
  return { title: '竹科靈糧堂聖經', body: `${friendName} 已加你為好友` };
}
/** 第十七版 g4: short, then which chapters. */
export function answersOpenNotificationText(passages: string): { title: string; body: string } {
  return { title: '今日答題已開放', body: passages || '讀完了就來答' };
}
