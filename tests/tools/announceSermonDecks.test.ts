import { describe, expect, it } from 'vitest';
import { readWeekFiles } from '../../tools/announce/build';
import { classifyFile } from '../../tools/announce/parse';

const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const pptx = (name: string) => ({ id: name, name, mimeType: PPTX });
const pdf = (name: string) => ({ id: name, name, mimeType: 'application/pdf' });

/**
 * The real folder names of 10/04–12/06. From 11/08 to 12/24 the classifier was down and the name rules knew only 講道,
 * so members saw the 報告 deck alone (光佑 2026-12-24: 「好像講道的投影片都沒有上去」).
 */
describe('sermon decks by file name alone', () => {
  it.each([
    ['2026-12-06', null, [pptx('20261206聖餐and青崇報告PPT.pptx'), pptx('青崇信息1206.pptx')], '20261206聖餐and青崇報告PPT.pptx', '青崇信息1206.pptx'],
    ['2026-11-29', null, [pptx('青崇感恩節信息1129.pptx'), pptx('青年崇拜1129.pptx')], '青年崇拜1129.pptx', '青崇感恩節信息1129.pptx'],
    ['2026-11-15', '淑君', [pptx('20261115青崇報告PPT.pptx'), pdf('淑君 青年館1115.pdf')], '20261115青崇報告PPT.pptx', '淑君 青年館1115.pdf'],
    ['2026-11-01', null, [pptx('20261101 青崇講章 (創11巴別塔).pptx'), pptx('20261101聖餐and青崇報告PPT.pptx')], '20261101聖餐and青崇報告PPT.pptx', '20261101 青崇講章 (創11巴別塔).pptx'],
    ['2026-10-18', null, [pptx('20261018青崇分享：舵.pptx')], null, '20261018青崇分享：舵.pptx'],
    ['2026-10-04', null, [pptx('20261004青崇(全)PPT.pptx'), pptx('你的兄弟在哪裡_V3.pptx')], '20261004青崇(全)PPT.pptx', '你的兄弟在哪裡_V3.pptx'],
    ['2026-12-13', null, [pptx('20261213青崇報告PPT.pptx')], '20261213青崇報告PPT.pptx', null],
  ])('%s', (week, speaker, entries, report, sermon) => {
    const files = readWeekFiles(entries, week, speaker);
    if (report) expect(files.slides).toContain(report); else expect(files.slides).toBeNull();
    if (sermon) expect(files.sermonSlides).toContain(sermon); else expect(files.sermonSlides).toBeNull();
  });
  it('keeps recordings and transcripts whose names also say 信息', () => {
    expect(classifyFile('20261115 第一堂 錄音 11-15 主日信息：創世紀系列.mp4', 'video/mp4')).toBe('audio');
    expect(classifyFile('20261115 第一堂 逐字稿 11-15 主日信息：創世紀系列.pdf', 'application/pdf')).toBe('transcript');
    expect(classifyFile('opening-all-want-11.8-22.mp4', 'video/mp4')).toBe('video');
  });
});
