import { useSyncExternalStore } from 'react';

/** 好友 and what is behind it have a header of their own (「‹ 好友」): the tab's 「積分」 bar steps aside while they show. */
let open = false;
const listeners = new Set<() => void>();
export function setListsOpen(next: boolean): void { if (open === next) return; open = next; listeners.forEach((listener) => listener()); }
export const useListsOpen = (): boolean => useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => open, () => open);
