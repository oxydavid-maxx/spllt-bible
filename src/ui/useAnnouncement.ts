import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { Announcement, createAnnouncementClient } from '../services/announcementClient';
import { subscribeAppActive } from '../services/appVisibility';
import type { AnnouncementStatus } from './AnnouncementBoard';

type AnnouncementClient = Pick<ReturnType<typeof createAnnouncementClient>, 'readCached' | 'load' | 'cancel'>;

/**
 * The published announcement for the 公告 tab: the device copy at once, then the published one.
 *
 * Read when the tab comes into view, and again when the app returns to the foreground with the tab still
 * showing: a navigation focus event does not fire for that, so the board used to stay on last week's copy
 * (維護者 2026-12-22). Until the published file arrives the status says so.
 */
export function useAnnouncement(client: AnnouncementClient) {
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [status, setStatus] = useState<AnnouncementStatus>('updating');
  const [loaded, setLoaded] = useState(false);
  const run = useRef(0);

  const load = useCallback(() => {
    const id = ++run.current;
    let settled = false;
    client.cancel();
    setStatus('updating');
    void client.readCached().then((cached) => {
      if (id !== run.current || settled || !cached) return;
      setAnnouncement((shown) => shown ?? cached);
      setLoaded(true);
    });
    void client.load().then((result) => {
      settled = true;
      if (id !== run.current) return;
      // A failed read never takes away what is already on screen.
      setAnnouncement((shown) => (result.stale ? shown ?? result.announcement : result.announcement));
      setStatus(result.stale ? 'offline' : 'fresh');
      setLoaded(true);
    });
  }, [client]);

  useFocusEffect(useCallback(() => {
    load();
    const unsubscribe = subscribeAppActive(load);
    return () => { unsubscribe(); run.current += 1; client.cancel(); };
  }, [client, load]));

  return { announcement, status, loaded, retry: load };
}
