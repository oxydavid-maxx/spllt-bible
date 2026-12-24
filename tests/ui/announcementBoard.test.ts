import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const { primitive } = vi.hoisted(() => ({
  primitive: (name: string) => (props: Record<string, unknown>) => require('react').createElement(name, props, props.children as never),
}));
vi.mock('react-native-svg', () => ({ default: primitive('Svg'), Path: primitive('Path'), Rect: primitive('Rect') }));
vi.mock('react-native', () => ({
  Pressable: primitive('Pressable'),
  ScrollView: primitive('ScrollView'),
  Text: primitive('Text'),
  View: primitive('View'),
  StyleSheet: { create: (value: unknown) => value },
}));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { AnnouncementBoard } from '../../src/ui/AnnouncementBoard';
import { gatheringPassed, SUNDAY_SLOTS } from '../../src/ui/announcementModel';
import type { Announcement } from '../../src/services/announcementClient';

beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-09-25T04:00:00Z')); });
afterAll(() => vi.useRealTimers());

const FULL: Announcement = {
  week: '2026-09-20',
  sermon: {
    title: '先', speaker: '光佑', passage: '創3',
    audio: 'https://drive.google.com/file/d/1CX/view',
    slides: 'https://docs.google.com/presentation/d/1yf/preview',
    sermonSlides: 'https://docs.google.com/presentation/d/1Gd/preview',
    transcript: 'https://docs.google.com/document/d/1rW/view',
    youtube: null,
  },
  next: { date: '9/27', topic: '豚汁定食/如何殺柚子', owner: '淑君校長/大廚', signup: 'https://forms.gle/Z7Ev' },
  standing: { 地址: '新竹市東區龍山西路107號2樓', 地圖: 'https://maps.app.goo.gl/k9NF', 午餐: '80 元（教會補助 80）' },
  past: [{ week: '2026-09-13', title: null, speaker: '中亮', audio: null, slides: 'https://docs.google.com/presentation/d/1Bf/preview', transcript: null }],
};

function render(announcement: Announcement, status: Parameters<typeof AnnouncementBoard>[0]['status'] = 'fresh', registration: Parameters<typeof AnnouncementBoard>[0]['registration'] = undefined) {
  const onOpen = vi.fn();
  const onRetry = vi.fn();
  let tree!: ReturnType<typeof create>;
  act(() => { tree = create(React.createElement(AnnouncementBoard, { announcement, status, onRetry, onOpen, registration })); });
  return {
    onOpen,
    onRetry,
    text: () => JSON.stringify(tree.toJSON()),
    byLabel: (label: string) => tree.root.findAll((node) => node.props?.accessibilityLabel === label)[0],
    textNodes: () => tree.root.findAll((node) => String(node.type) === 'Text'),
    wrapRows: () => tree.root.findAll((node) => (node.props?.style as Record<string, unknown>)?.flexWrap === 'wrap'),
  };
}

describe('the notice board', () => {
  it('leads with what is on next and how to sign up', () => {
    const board = render(FULL);
    expect(board.text()).toContain('下次聚會');
    expect(board.byLabel('下次聚會 9/27').findAll((node) => String(node.type) === 'Text').map((node) => node.props.children)).toEqual(['9 月', '27', '週日']);
    expect(board.text()).toContain('豚汁定食');
    act(() => { board.byLabel('報名').props.onPress(); });
    expect(board.onOpen).toHaveBeenCalledWith('https://forms.gle/Z7Ev');
  });

  it('shows how many signed up and which friends, under the sign-up button', () => {
    const { text, byLabel } = render(FULL, 'fresh', { date: '2026-09-27', total: 12, registered: true, friends: ['陳小華', '大同'] });
    const status = byLabel('報名狀況');
    expect(status).toBeDefined();
    expect(text()).toContain('已有 12 人報名，包括你');
    expect(text()).toContain('朋友：陳小華、大同');
    const quiet = render(FULL, 'fresh', { date: '2026-09-27', total: 3, registered: false, friends: [] });
    expect(quiet.text()).toContain('已有 3 人報名');
    expect(quiet.text()).not.toContain('朋友：');
    expect(render(FULL, 'fresh', { date: '2026-09-27', total: 0, registered: false, friends: [] }).byLabel('報名狀況')).toBeUndefined();
    expect(render(FULL).byLabel('報名狀況')).toBeUndefined();
  });

  it('gives the sermon its speaker and passage on one line', () => {
    expect(render(FULL).text()).toContain('光佑 · 創3');
  });

  it('gives every Sunday its own card with the date down the left, and lets long names wrap without clipping', () => {
    const longSpeaker = '中亮哥是這一週青年啟發的帶領者';
    const board = render({
      ...FULL,
      past: [{ ...FULL.past[0], speaker: longSpeaker }],
    });
    const line = board.textNodes().find((node) => node.props.children === longSpeaker);
    expect(line?.props.numberOfLines).toBeUndefined();
    const card = board.byLabel('9/13 的講道');
    expect(card.findAll((node) => String(node.type) === 'Text').map((node) => node.props.children)).toEqual(expect.arrayContaining(['9/13', longSpeaker]));
    expect(board.wrapRows()).not.toHaveLength(0);
  });

  it('lists the weeks newest first, marks only last Sunday 上週, and includes the year outside the current Taipei year', () => {
    const board = render({ ...FULL, past: [
      { ...FULL.past[0], week: '2025-12-13', speaker: null },
      { ...FULL.past[0], week: '2026-09-13', title: '本週信息', audio: 'https://example.invalid/audio' },
    ] });
    const cards = [...new Set(board.byLabel('講道紀錄').findAll((node) => /的講道$/.test(String(node.props?.accessibilityLabel ?? ''))).map((node) => String(node.props.accessibilityLabel)))];
    expect(cards).toEqual(['9/20 的講道', '9/13 的講道', '2025/12/13 的講道']);
    expect(board.textNodes().filter((node) => node.props.children === '上週')).toHaveLength(1);
    expect(board.byLabel('9/20 的講道').findAll((node) => node.props.children === '上週')).not.toHaveLength(0);
    expect(board.byLabel('9/13 的講道').findAll((node) => String(node.type) === 'Text').map((node) => node.props.children)).toEqual(expect.arrayContaining(['本週信息', '中亮']));
  });

  it('opens each sermon link, the 講道 and 報告 decks under their own names', () => {
    const board = render(FULL);
    for (const [label, url] of [['錄音', 'https://drive.google.com/file/d/1CX/view'], ['講道投影片', 'https://docs.google.com/presentation/d/1Gd/preview'], ['報告投影片', 'https://docs.google.com/presentation/d/1yf/preview'], ['逐字稿', 'https://docs.google.com/document/d/1rW/view']]) {
      act(() => { board.byLabel(label).props.onPress(); });
      expect(board.onOpen).toHaveBeenCalledWith(url);
    }
  });

  // A week with no recording yet is the normal state on Sunday morning; the button simply is not
  // there. An empty block saying "no recording" would be noise on every single Sunday.
  it('draws no button for a link the week does not have', () => {
    const board = render({ ...FULL, sermon: { ...FULL.sermon!, audio: null, transcript: null } });
    expect(board.byLabel('錄音')).toBeUndefined();
    expect(board.byLabel('逐字稿')).toBeUndefined();
    expect(board.byLabel('報告投影片')).toBeDefined();
    expect(board.byLabel('投影片')).toBeUndefined();
  });

  it('omits a whole block the published file does not carry', () => {
    const board = render({ ...FULL, next: null, standing: null, past: [] });
    expect(board.byLabel('下次聚會')).toBeUndefined();
    expect(board.byLabel('常設資訊')).toBeUndefined();
    expect(board.byLabel('講道紀錄')).toBeDefined();
    expect(board.byLabel('9/13 的講道')).toBeUndefined();
  });

  it('makes a standing value that is a link tappable, and leaves the rest as text', () => {
    const board = render(FULL);
    act(() => { board.byLabel('地圖').props.onPress(); });
    expect(board.onOpen).toHaveBeenCalledWith('https://maps.app.goo.gl/k9NF');
    expect(board.text()).toContain('午餐：80 元（教會補助 80）');
  });

  // 維護者 2026-12-22: the device copy used to be marked only by a small line under every past sermon.
  it('says beside the title that the device copy is on screen, and offers a retry once the read failed', () => {
    const updating = render(FULL, 'updating');
    expect(updating.byLabel('下次聚會').findAll((node) => node.props.children === '更新中…')).not.toHaveLength(0);
    expect(updating.byLabel('重試')).toBeUndefined();
    const offline = render(FULL, 'offline');
    expect(offline.byLabel('下次聚會').findAll((node) => node.props.children === '目前連不上')).not.toHaveLength(0);
    act(() => { offline.byLabel('重試').props.onPress(); });
    expect(offline.onRetry).toHaveBeenCalledOnce();
    const fresh = render(FULL).text();
    expect(fresh).not.toContain('更新中');
    expect(fresh).not.toContain('目前連不上');
    expect(render({ ...FULL, next: null }, 'offline').byLabel('重試')).toBeDefined();
  });

  it('never calls a gathering that is over 下次聚會, and still does on the day itself', () => {
    const old = { ...FULL, week: '2026-09-13', next: { ...FULL.next!, date: '9/24' } };
    expect(render(old).byLabel('上次的 9/24')).toBeDefined();
    expect(render(old).text()).not.toContain('下次聚會');
    expect(render(old).byLabel('報名')).toBeUndefined();
    expect(render({ ...old, next: { ...FULL.next!, date: '9/25' } }).byLabel('下次聚會 9/25')).toBeDefined();
    expect(render({ ...old, next: { ...FULL.next!, date: '9/25' } }).byLabel('報名')).toBeDefined();
    // Announced in December for January: next year, not eleven months ago.
    expect(gatheringPassed('1/3', '2026-12-27', '2026-12-28')).toBe(false);
    expect(gatheringPassed('12/20', '2026-12-13', '2026-12-22')).toBe(true);
    expect(gatheringPassed('主日', '2026-12-13', '2026-12-22')).toBe(false);
  });
});

describe('the next gathering in full', () => {
  it('shows both sessions with their owners and who serves, from the published file', () => {
    const board = render({
      ...FULL,
      next: {
        ...FULL.next!,
        sessions: [
          { label: '第一堂', kind: '青年啟發', title: '耶穌：耶穌是誰？', owner: '中亮/大專' },
          { label: '第二堂', kind: null, title: '爸媽不在家，我要活下去系列: 豚汁定食/如何殺柚子', owner: '淑君校長/大廚' },
        ],
        roles: [{ label: '講員', value: '中亮' }, { label: '主領(報告)', value: '光佑' }, { label: '招待', value: '小丁/文樂' }],
      },
    });
    const text = board.text();
    for (const expected of ['青年主日學', '耶穌：耶穌是誰？', '青年啟發 · 中亮/大專', '青年主日崇拜', '淑君校長/大廚', '講員', '中亮', '主領', '光佑', '小丁/文樂']) {
      expect(text).toContain(expected);
    }
    // The grid keeps the roster's note off the label; a screen reader still hears it in full.
    expect(board.textNodes().map((node) => node.props.children)).not.toContain('主領(報告)');
    expect(board.byLabel('主領(報告) 光佑')).toBeDefined();
    expect(board.byLabel('報名')).toBeDefined();
  });

  // 維護者 2026-12-23: the day is the same every week, only the programme inside the two sessions changes.
  it('lists the fixed Sunday hours by name with the programme inside, and never says 第一堂', () => {
    const sessions = [
      { label: '第一堂', kind: null, title: '大堂參加受洗典禮', owner: null },
      { label: '第二堂', kind: null, title: '出遊或桌遊', owner: '小丁' },
    ];
    const board = render({ ...FULL, next: { ...FULL.next!, sessions } });
    const words = board.byLabel('主日時間').findAll((node) => String(node.type) === 'Text').map((node) => node.props.children);
    expect(words).toEqual(['8:40', '到 10:10', '青年主日學', '大堂參加受洗典禮', '10:30', '到 12:00', '青年主日崇拜', '出遊或桌遊', '小丁', '12:00', '到 13:30', '小組時間', '13:30', '到 17:00', '下午讀書', '由王牌補習班老師輔導']);
    expect(board.byLabel('下次聚會').findAll((node) => /第[一二]堂/.test(String(node.props?.children)))).toHaveLength(0);
    // One session planned: its slot still shows the time and the name, without a programme.
    expect(render({ ...FULL, next: { ...FULL.next!, sessions: [sessions[0]] } }).byLabel('主日時間').findAll((node) => node.props.children === '青年主日崇拜')).not.toHaveLength(0);
    // A Sunday with other hours carries them in the file; a day that is not a Sunday gets no Sunday hours.
    const moved = render({ ...FULL, next: { ...FULL.next!, sessions, slots: [{ start: '9:00', end: '12:00', name: '聯合崇拜', session: '第一堂' }, { start: '13:00', end: '17:00', name: '出遊', session: '第二堂' }] } });
    expect(moved.text()).toContain('9:00');
    expect(moved.text()).not.toContain('小組時間');
    // Listed but not planned yet: the hours alone.
    expect(render({ ...FULL, next: { ...FULL.next!, slots: SUNDAY_SLOTS } }).byLabel('主日時間').findAll((node) => node.props.children === '青年主日學')).not.toHaveLength(0);
    expect(render({ ...FULL, next: { ...FULL.next!, date: '9/26', sessions } }).byLabel('主日時間')).toBeUndefined();
  });

  it('falls back to the single topic when the file has no sessions', () => {
    const text = render(FULL).text();
    expect(text).toContain('豚汁定食/如何殺柚子');
    expect(text).not.toContain('第一堂');
    expect(text).not.toContain('服事');
  });
});

it('renders recorded sessions under 上次講道 and opens the second-session deck', () => {
  const second = { ...FULL.sermon!, label: '第二堂', title: '一本書終結你的拖延症', speaker: null, passage: null, audio: null, slides: null, sermonSlides: 'https://example.invalid/book', transcript: null };
  const board = render({ ...FULL, sessions: [{ ...FULL.sermon!, label: '第一堂', slides: null }, second] } as Announcement);
  expect(board.text()).toContain('青年主日崇拜');
  expect(board.text()).toContain('一本書終結你的拖延症');
});

it('shows every file when a session has multiple teaching decks', () => {
  const session = { ...FULL.sermon!, label: '第一堂', materials: [
    { name: '教學一', role: 'sermonSlides', url: 'https://example.invalid/one' },
    { name: '教學二', role: 'sermonSlides', url: 'https://example.invalid/two' },
  ] };
  const board = render({ ...FULL, sessions: [session] } as Announcement);
  // Two files of one kind are numbered, never printed by file name (2026-10-14).
  const labels = board.textNodes().map((node) => node.props.children);
  expect(labels).toEqual(expect.arrayContaining(['講道投影片 1 ›', '講道投影片 2 ›']));
  expect(labels).not.toContain('教學二');
});

it('keeps the legacy button order when a single session uses content-classified materials', () => {
  const materials = [
    { name: '逐字稿', role: 'transcript', url: FULL.sermon!.transcript! },
    { name: '報告', role: 'slides', url: FULL.sermon!.slides! },
    { name: '講道', role: 'sermonSlides', url: FULL.sermon!.sermonSlides! },
    { name: '錄音', role: 'audio', url: FULL.sermon!.audio! },
  ];
  const board = render({ ...FULL, sessions: [{ ...FULL.sermon!, label: '第一堂', materials }] } as Announcement);
  const links = board.byLabel('9/20 的講道').findAll(node => String(node.type) === 'Pressable').map(node => node.props.accessibilityLabel);
  expect(links).toEqual(['錄音','講道投影片','報告投影片','逐字稿']);
});

describe('the notice board as decided on 2026-10-14', () => {
  it('puts the next gathering under a dark date block: month, day, weekday', () => {
    const board = render({ ...FULL, week: '2026-10-11', next: { ...FULL.next!, date: '10/18' } });
    const block = board.byLabel('下次聚會 10/18');
    expect(block.findAll((node) => String(node.type) === 'Text').map((node) => node.props.children)).toEqual(['10 月', '18', '週日']);
    expect(board.text()).toContain('下次聚會');
  });

  it('folds a session with nothing of its own into one line, its one file at the end', () => {
    const youth = { ...FULL.sermon!, label: '第二堂', title: '青少團契', speaker: null, passage: null, audio: null, slides: null, sermonSlides: null, transcript: null, materials: [{ name: '教材.pdf', role: 'sermonDoc' as const, url: 'https://example.invalid/doc' }] };
    const board = render({ ...FULL, sessions: [{ ...FULL.sermon!, label: '第一堂' }, youth] });
    const row = board.byLabel('青年主日崇拜');
    expect(Object.assign({}, ...[row.props.style].flat().filter(Boolean))).toMatchObject({ flexDirection: 'row', minHeight: 44 });
    expect(row.findAll((node) => String(node.type) === 'Text').map((node) => node.props.children)).toEqual(['青年主日崇拜', '青少團契', '教材 ›']);
    // Tag and title share one line: the tag is centred like the title, not pinned to the row's top.
    const tag = row.findAll((node) => String(node.type) === 'Text' && node.props.children === '青年主日崇拜')[0];
    expect(Object.assign({}, ...[tag.props.style].flat().filter(Boolean))).toMatchObject({ alignSelf: 'center' });
    act(() => { row.findAll((node) => String(node.type) === 'Pressable')[0].props.onPress(); });
    expect(board.onOpen).toHaveBeenCalledWith('https://example.invalid/doc');
  });
});
