import { existsSync, readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { describe, expect, it, vi } from 'vitest';

// 答題 v2 的畫面 (光佑 2026-12-13): 我的小組只在我的帳戶改、積分卡「答題｜讀經」、一起答題卡只寫人數。
const primitive = vi.hoisted(() => (name: string) => (props: { children?: unknown }) => require('react').createElement(name, props, props.children));
vi.mock('react-native', () => ({ Pressable: primitive('Pressable'), Text: primitive('Text'), View: primitive('View'), StyleSheet: { create: (value: unknown) => value } }));
vi.mock('react-native-svg', () => { const el = (name: string) => (props: { children?: unknown }) => require('react').createElement(name, props, props.children); return { default: el('Svg'), Path: el('Path'), Circle: el('Circle'), G: el('G'), Line: el('Line'), Polyline: el('Polyline'), Rect: el('Rect'), Text: el('SvgText') }; });

import { groupRow } from '../../src/ui/quiz/quizModel';

const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('我的小組：只顯示，只在我的帳戶改', () => {
  it('帳戶頁那一列：有小組是「改」，沒選是「選」，表單改了組名是「請重選」', () => {
    expect(groupRow({ identity: { group: '應許' }, stale: false })).toEqual({ value: '應許', action: '改', warn: false });
    expect(groupRow({ identity: { group: null }, stale: false })).toEqual({ value: '還沒選', action: '選', warn: false });
    expect(groupRow({ identity: { group: '應許' }, stale: true })).toEqual({ value: '應許 · 請重選', action: '重選', warn: true });
  });

  it('帳戶頁：自己的名字、提醒、其他、管理者、登出；名字、小組、在哪裡聚會在個人資料；面板開著時擋住自動更新', () => {
    const surface = source('src/ui/accountSurfaceComponent.tsx');
    const order = ['onPress={onOpenProfile}', '<ReminderSettings', '{others}', '{adminEntry}', 'accessibilityLabel="登出"'].map((tag) => surface.indexOf(tag));
    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((left, right) => left - right)).toEqual(order);
    const profile = source('app/profile.tsx');
    expect(['<NameSetting />', '<SmallGroupSetting />', '<CongregationSetting />'].map((tag) => profile.includes(tag))).toEqual([true, true, true]);
    const row = source('src/ui/quiz/SmallGroupSetting.tsx');
    expect(row).toContain('access.quiz');
    expect(row).toContain("useAutoUpdateHold(open, '正在選小組')");
    expect(row).toContain('GROUP_SAVE_FAILED');
  });
});

describe('朗讀聽完就算讀完：接線', () => {
  it('只在 Android 開，原因寫在同一處；開關和判定共用一個常數', () => {
    const stores = source('src/ui/listenCompletionStores.ts');
    expect(stores).toContain("export const LISTEN_COMPLETION_AVAILABLE = Platform.OS === 'android';");
    expect(stores).toMatch(/Android only in this version: background playback and its progress events have not been verified on iOS/);
    expect(source('src/ui/ListenCompletionSetting.tsx')).toContain('if (!LISTEN_COMPLETION_AVAILABLE || !memberId || !snapshot.ready) return null;');
    expect(source('src/ui/useListenCompletion.ts')).toContain('const on = LISTEN_COMPLETION_AVAILABLE && memberId !== null && preference.ready && preference.preferences.enabled;');
  });

  it('開關的字；預設開 (沿用接續讀經那個開關的存法，另一個 key)', async () => {
    const setting = source('src/ui/ListenCompletionSetting.tsx');
    expect(setting).toContain("'朗讀聽完就算讀完'");
    expect(setting).toContain("'從頭聽完今天每一章'");
    const { createReaderAutoplayPreferencesStore, LISTEN_COMPLETION_KEY } = await import('../../src/services/readerAutoplayPreferences');
    const keys: string[] = [];
    const store = createReaderAutoplayPreferencesStore({ getItem: async () => null, setItem: async (key) => { keys.push(key); } }, LISTEN_COMPLETION_KEY);
    await store.load('m');
    expect(store.getSnapshot('m').preferences.enabled).toBe(true);
    await store.update('m', false);
    expect(store.getSnapshot('m').preferences.enabled).toBe(false);
    expect(keys).toEqual(['qingmu.reader.listen-completes.v1.m-6d']);
  });

  it('聽完走的是按鈕同一個 complete()；每一天只自動一次；進度來自播放器自己的事件', () => {
    const hook = source('src/ui/useListenCompletion.ts');
    expect(hook).toContain('if (now.completed) { listenedChapters.markAutoCompleted(now.memberId, now.date, false); return; }');
    expect(hook).toMatch(/if \(!now\.canComplete \|\| listenedChapters\.autoCompleted\(now\.memberId, now\.date\) \|\| !listenedChapters\.dayListened\(now\.memberId, now\.date, now\.references\)\) return;\s+listenedChapters\.markAutoCompleted\(now\.memberId, now\.date\);\s+now\.complete\(\);/);
    const reader = source('app/(tabs)/reader.tsx');
    expect(reader).toContain('complete: () => { onComplete(); completedDates.current.add(selectedDate); setListenedQuiz(selectedDate); },');
    expect(reader).toContain('onNarrationStatus={listenCompletion.onNarrationStatus}');
    expect(reader).toContain('date: selectedDate,');
    const controls = source('src/ui/ChapterAudioControls.tsx');
    expect(controls).toMatch(/addListener\('playbackStatusUpdate', status => \{[\s\S]{0,400}onNarrationStatus\(chapterUsfm, \{\s+atMs: Date\.now\(\), position: status\.currentTime, playing: status\.playing === true, rate:/);
  });
});
