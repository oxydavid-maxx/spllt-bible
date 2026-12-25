import { createRequire } from 'node:module';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// look.ts asks the phone through require(), so a phone is put where require() finds it.
const need = createRequire(new URL('../../src/ui/look.ts', import.meta.url)), names = ['expo-secure-store', 'react-native'] as const;
const phone = { kept: {} as Record<string, string>, own: 'dark', put: 'unspecified', calls: [] as string[] };
beforeEach(() => {
  Object.assign(phone, { kept: {}, own: 'dark', put: 'unspecified', calls: [] });
  const doubles = { 'expo-secure-store': { getItem: (key: string) => phone.kept[key] ?? null, setItemAsync: async (key: string, value: string) => { phone.kept[key] = value; } },
    'react-native': { Appearance: { getColorScheme: () => phone.put === 'unspecified' ? phone.own : phone.put, setColorScheme: (scheme: string) => { phone.put = scheme; phone.calls.push(scheme); } } } };
  for (const name of names) { const path = need.resolve(name); need.cache[path] = { id: path, filename: path, loaded: true, exports: doubles[name] } as unknown as NodeJS.Module; }
  vi.resetModules();
});
afterEach(() => { for (const name of names) delete need.cache[need.resolve(name)]; });

it('跟手機 stays free to follow the phone, whatever panels were opened by night', async () => {
  phone.kept['qingmu.look.v1'] = '{"night":"system"}';
  const look = await import('../../src/ui/look');
  expect([look.STARTED_NIGHT, look.lightChanged()]).toEqual([true, false]);
  look.dressPhoneAgain();
  phone.own = 'light';
  expect([phone.put, look.lightChanged()]).toEqual(['unspecified', true]);
});
it('一直深色 puts the dark back on the phone, and the day it moved on is remembered', async () => {
  Object.assign(phone, { own: 'light' }); phone.kept['qingmu.look.v1'] = '{"night":"dark"}';
  const look = await import('../../src/ui/look');
  look.dressPhoneAgain();
  expect(phone.calls).toEqual(['dark', 'unspecified', 'dark']);
  expect([look.firstOpenOf('2027-01-05'), look.firstOpenOf('2027-01-05'), look.firstOpenOf('2027-01-06')]).toEqual([true, false, true]);
});
