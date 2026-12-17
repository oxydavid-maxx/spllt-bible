import { describe, expect, it } from 'vitest';
import { createChapterAudioResolver } from '../../server/genericChapterAudio';

// 光佑 2026-12-18「沒辦法按播放」: the catalogue's default recording (女聲版 1310) gave an mp3 the CDN refuses (403);
// recording 27 of the same version played. A refused file is skipped and the next recording is handed out.
const timing = Array.from({ length: 3 }, (_, index) => ({ usfm: `REV.11.${index + 1}`, start: index * 10, end: index * 10 + 10 }));
const catalogue = {
  response: {
    code: 200,
    data: [
      { id: 1310, version_id: 46, title: '女聲版', default: true, dramatized: false, timing, download_urls: { format_mp3_32k: '//cdn.example/1310/REV/11.mp3?version_id=46', format_hls: '//hls.example/1310/REV/11.m3u8?version_id=46' } },
      { id: 27, version_id: 46, title: '聖經誦讀', default: false, dramatized: true, timing, download_urls: { format_mp3_32k: '//cdn.example/27/REV/11.mp3?version_id=46' } },
    ],
  },
};
const answer = (status: number, body = '') => new Response(body, { status, headers: { 'content-type': 'application/json' } });

describe('朗讀：CDN 擋掉的錄音換下一個', () => {
  it('預設錄音的 mp3 回 403：改給同一個錄音的 HLS，聲音和經節時間都不變', async () => {
    const asked: string[] = [];
    const stub = (async (url: string) => {
      asked.push(url);
      if (url.includes('chapter.json')) return answer(200, JSON.stringify(catalogue));
      return answer(url.includes('cdn.example/1310/') ? 403 : 206);
    }) as unknown as typeof fetch;
    const resolve = createChapterAudioResolver({ fetchImpl: stub, probeImpl: stub });
    const value = await resolve(46, 'REV.11');
    expect(value.status).toBe('verified_source');
    expect(value.uri).toBe('https://hls.example/1310/REV/11.m3u8?version_id=46');
    expect(value.provenance?.recordingId).toBe('1310');
    expect(asked.some((url) => url.includes('/1310/'))).toBe(true);
  });

  it('預設錄音播得到：照舊用它；檢查檔案時網路出錯不算被擋', async () => {
    const okStub = (async (url: string) => url.includes('chapter.json') ? answer(200, JSON.stringify(catalogue)) : answer(206)) as unknown as typeof fetch;
    const ok = createChapterAudioResolver({ fetchImpl: okStub, probeImpl: okStub });
    expect((await ok(46, 'REV.11')).provenance?.recordingId).toBe('1310');
    const flakyStub = (async (url: string) => { if (url.includes('chapter.json')) return answer(200, JSON.stringify(catalogue)); throw new Error('offline'); }) as unknown as typeof fetch;
    const flaky = createChapterAudioResolver({ fetchImpl: flakyStub, probeImpl: flakyStub });
    expect((await flaky(46, 'REV.11')).provenance?.recordingId).toBe('1310');
  });

  it('每個錄音都被擋：說暫時不能播，不給網址', async () => {
    const refusing = (async (url: string) => url.includes('chapter.json') ? answer(200, JSON.stringify(catalogue)) : answer(403)) as unknown as typeof fetch;
    const resolve = createChapterAudioResolver({ fetchImpl: refusing, probeImpl: refusing });
    const value = await resolve(46, 'REV.11');
    expect(value.status).not.toBe('verified_source');
  });

  it('同一個錄音的 mp3 和 HLS 都被擋：換下一個錄音', async () => {
    const stub = (async (url: string) => url.includes('chapter.json') ? answer(200, JSON.stringify(catalogue)) : answer(url.includes('/1310/') ? 403 : 206)) as unknown as typeof fetch;
    const value = await createChapterAudioResolver({ fetchImpl: stub, probeImpl: stub })(46, 'REV.11');
    expect(value.provenance?.recordingId).toBe('27');
  });

  it('快取住的檔案半小時後再問一次：變成 403 就丟掉、重查，換能播的', async () => {
    let clock = Date.parse('2026-12-18T00:00:00Z');
    let refuse1310 = false;
    const stub = (async (url: string) => url.includes('chapter.json') ? answer(200, JSON.stringify(catalogue)) : answer(refuse1310 && url.includes('/1310/') ? 403 : 206)) as unknown as typeof fetch;
    const resolve = createChapterAudioResolver({ fetchImpl: stub, probeImpl: stub, now: () => clock });
    expect((await resolve(46, 'REV.11')).provenance?.recordingId).toBe('1310');
    refuse1310 = true;
    clock += 10 * 60_000;
    expect((await resolve(46, 'REV.11')).provenance?.recordingId).toBe('1310'); // inside the half hour: not asked again
    clock += 25 * 60_000;
    expect((await resolve(46, 'REV.11')).provenance?.recordingId).toBe('27');
  });

  it('檔案三秒不回應算打不開，換下一個格式', async () => {
    const stub = (async (url: string, init?: RequestInit) => {
      if (url.includes('chapter.json')) return answer(200, JSON.stringify(catalogue));
      if (url.includes('cdn.example/1310/')) return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
      return answer(206);
    }) as unknown as typeof fetch;
    const value = await createChapterAudioResolver({ fetchImpl: stub, probeImpl: stub })(46, 'REV.11');
    expect(value.uri).toBe('https://hls.example/1310/REV/11.m3u8?version_id=46');
  }, 10_000);
});
