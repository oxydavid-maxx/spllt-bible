import { beforeEach, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({ active: null as null | (() => void), blur: null as null | (() => void) }));
vi.mock('expo-router', () => ({
  useFocusEffect: (effect: () => () => void) => require('react').useEffect(() => { const stop = effect(); app.blur = stop; return stop; }, [effect]),
}));
vi.mock('../../src/services/appVisibility', () => ({
  subscribeAppActive: (listener: () => void) => { app.active = listener; return () => { app.active = null; }; },
}));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { useAnnouncement } from '../../src/ui/useAnnouncement';
import type { Announcement, AnnouncementResult } from '../../src/services/announcementClient';

const week = (value: string): Announcement => ({ week: value, sermon: null, next: null, standing: null, past: [] });
const OLD = week('2026-12-13');
const NEW = week('2026-12-20');

let seen: ReturnType<typeof useAnnouncement>;
let answers: Array<(result: AnnouncementResult) => void>;
const client = { readCached: vi.fn(async () => OLD as Announcement | null), load: vi.fn(() => new Promise<AnnouncementResult>((resolve) => { answers.push(resolve); })), cancel: vi.fn() };
function Probe() { seen = useAnnouncement(client); return null; }
const answer = (index: number, result: AnnouncementResult) => act(async () => { answers[index](result); });

beforeEach(async () => {
  answers = []; vi.clearAllMocks();
  await act(async () => { create(React.createElement(Probe)); });
});

it('shows the device copy as updating, then the published one', async () => {
  expect(seen).toMatchObject({ announcement: OLD, status: 'updating' });
  await answer(0, { announcement: NEW, stale: false });
  expect(seen).toMatchObject({ announcement: NEW, status: 'fresh' });
});

it('keeps the device copy and says offline when the read fails; retry reads again', async () => {
  await answer(0, { announcement: OLD, stale: true });
  expect(seen).toMatchObject({ announcement: OLD, status: 'offline' });
  act(() => { seen.retry(); });
  expect(seen.status).toBe('updating');
  await answer(1, { announcement: NEW, stale: false });
  expect(seen).toMatchObject({ announcement: NEW, status: 'fresh' });
});

it('reads again when the app comes back with the tab still showing, and ignores the abandoned read', async () => {
  await act(async () => { app.active!(); });
  expect(client.load).toHaveBeenCalledTimes(2);
  await answer(0, { announcement: OLD, stale: true });
  expect(seen.status).toBe('updating');
  await answer(1, { announcement: NEW, stale: false });
  expect(seen).toMatchObject({ announcement: NEW, status: 'fresh' });
});

it('stops listening once the tab is left', () => {
  act(() => { app.blur!(); });
  expect(app.active).toBeNull();
});
