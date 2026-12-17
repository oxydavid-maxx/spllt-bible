import { statusMessage, type ContentCapability, type ResolutionStatus, type VerseTiming } from '../src/domain/chapterAudioContract';
import { formatReferenceZhTw } from '../src/domain/scriptureReference';
import observedAttributions from './chapterAudioAttributions.json';

/** Observed YouVersion consumer endpoint, also exercised by the accepted native POC.
 * No chapter registry, filename construction, app credential or media download is used.
 */
export const CHAPTER_AUDIO_ENDPOINT = 'https://audio-bible.youversionapi.com/3.1/chapter.json';
// Provider catalogue rows are stable; a 6 h server cache means a chapter's first open of the day
// does not pay the 1–8 s upstream hop (the client re-confirms every 5 min against this cache).
const CACHE_MS = 24 * 60 * 60 * 1000; // ceiling only: an entry never outlives its own validUntil (see cacheUntil)
const CACHE_MARGIN_MS = 15_000; // hand the app a body that is still valid after the network hop
// 2026-12-18: each file is asked for its first byte before it is handed out, and again every half hour from the cache.
const PROBE_TIMEOUT_MS = 3_000;
const RECHECK_FILE_MS = 30 * 60_000;
// Our own re-confirmation boundary, never a claimed provider expiry. Scripture text and the
// recordings themselves do not change; the observed address is content-hashed and the CDN
// itself states max-age=432000 (5 days). We re-confirm daily only so a catalogue change
// (a withdrawn or replaced recording) cannot be served indefinitely from one observation.
const RECONFIRM_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 128;
const MAX_METADATA_BYTES = 2_000_000;
const object = (value: unknown): Record<string, unknown> | null => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

function unavailable(versionId: number, usfm: string, status: ResolutionStatus, reason = statusMessage(status)): ContentCapability {
  return { identity: { versionId, usfm }, text: false, audio: false, offline: false, status, reason };
}
function matchedChapter(timing: unknown, usfm: string): boolean {
  return Array.isArray(timing) && timing.some(value => {
    const row = object(value);
    return typeof row?.usfm === 'string' && row.usfm.toUpperCase().startsWith(`${usfm}.`);
  });
}
/**
 * The first verse of one contiguous span of THIS chapter: PSA.105.5, PSA.105.5-6, or the merged-unit
 * form PSA.105.5+PSA.105.6 that some recordings use where the text merges verses. Anything else is null.
 */
function firstVerseOf(value: string, usfm: string): number | null {
  let first: number | null = null, last = 0;
  for (const part of value.trim().toUpperCase().split('+')) {
    const match = /^([A-Z0-9]{2,5}\.[0-9]{1,3})\.([0-9]{1,3})(?:-([0-9]{1,3}))?$/.exec(part);
    if (!match || match[1] !== usfm) return null;
    const start = Number(match[2]), end = Number(match[3] ?? match[2]);
    if (end < start || (first !== null && start !== last + 1)) return null;
    first ??= start;
    last = end;
  }
  return first;
}
/** Per-verse timing of THIS recording for THIS chapter; malformed or foreign rows are dropped, never guessed. */
export function verseTimingOf(timing: unknown, usfm: string): VerseTiming[] {
  if (!Array.isArray(timing)) return [];
  const rows: VerseTiming[] = [];
  for (const value of timing) {
    const row = object(value);
    if (!row || typeof row.usfm !== 'string') continue;
    const verse = firstVerseOf(row.usfm, usfm);
    if (verse === null) continue;
    const start = Number(row.start);
    const end = Number(row.end);
    if (!Number.isInteger(verse) || verse < 1 || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) continue;
    rows.push({ verse, start, end });
  }
  rows.sort((left, right) => left.start - right.start || left.verse - right.verse);
  return rows.filter((row, index) => index === 0 || row.verse !== rows[index - 1].verse);
}
function streamUri(downloads: unknown, skip: ReadonlySet<string> = new Set()): string | null {
  const values = object(downloads);
  for (const key of ['format_mp3_32k', 'format_hls']) {
    const value = values?.[key]; if (!nonempty(value)) continue;
    try {
      const raw = value.trim(); const url = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
      if (url.protocol === 'https:' && url.hostname && !url.username && !url.password && !skip.has(url.toString())) return url.toString();
    } catch { /* A malformed MP3 can still have a valid endpoint-provided HLS alternative. */ }
  }
  return null;
}

/** Pure metadata boundary; selected source must answer for the requested version AND chapter. */
export function resolveChapterAudioMetadata(payload: unknown, versionId: number, usfm: string, observedAtMs: number, httpStatus = 200, skipUris: ReadonlySet<string> = new Set()): ContentCapability {
  const response = object(object(payload)?.response);
  const errors = object(response?.data)?.errors;
  if (httpStatus === 404 && response?.code === 404 && Array.isArray(errors) && errors.length > 0
    && errors.every(error => object(error)?.key === 'audio_bible.reference.not_found')) {
    return unavailable(versionId, usfm, 'explicit_no_audio');
  }
  if (httpStatus !== 200 || response?.code !== 200 || !Array.isArray(response.data)) return unavailable(versionId, usfm, 'temporarily_unavailable');
  const rows = response.data;
  if (!rows.length) return unavailable(versionId, usfm, 'explicit_no_audio');
  const identityMatches = rows.map(object).filter((row): row is Record<string, unknown> => Boolean(row && row.version_id === versionId && matchedChapter(row.timing, usfm)));
  if (!identityMatches.length) return unavailable(versionId, usfm, 'temporarily_unavailable');
  // Keep the accepted POC rule: reject explicit drama and any title naming synthetic voice.
  // Metadata has no independent human-narrator attestation; do not invent one from a missing field.
  const eligible = identityMatches.filter(row => !row.dramatized && !(typeof row.title === 'string' && row.title.toLowerCase().includes('synthetic')));
  if (!eligible.length) return unavailable(versionId, usfm, 'explicit_no_audio', '這一章目前沒有可用的一般朗讀');
  // A file the CDN refused is passed over (光佑 2026-12-18「沒辦法按播放」: 女聲版 1310 mp3 answered 403 and its HLS
  // 502): the recording's next format, or else the next recording.
  const toSources = (rows: Record<string, unknown>[]) => rows.flatMap(row => {
    const uri = streamUri(row.download_urls, skipUris);
    return uri && (typeof row.id === 'number' || nonempty(row.id)) && nonempty(row.title) ? [{ row, uri }] : [];
  });
  let sources = toSources(eligible);
  // Only when every plain reading's file was refused: a dramatized reading of the same version (聖經誦讀, 27) rather
  // than no audio at all. Synthetic voices stay out.
  if (!sources.length && skipUris.size > 0) {
    sources = toSources(identityMatches.filter(row => !(typeof row.title === 'string' && row.title.toLowerCase().includes('synthetic'))));
  }
  if (!sources.length) return unavailable(versionId, usfm, 'temporarily_unavailable');
  const defaults = sources.filter(({ row }) => row.default === true);
  if (defaults.length > 1) return unavailable(versionId, usfm, 'temporarily_unavailable');
  const { row, uri } = defaults[0] ?? sources[0];
  // Static recording attribution is distinct from a chapter URL registry. Apply
  // it only when both observed version and recording id match the live source.
  const edition = observedAttributions.find(value => value.versionId === versionId);
  const recording = edition?.recordings.find(value => String(value.id) === String(row.id));
  const verseTiming = verseTimingOf(row.timing, usfm);
  return {
    identity: { versionId, usfm }, text: true, audio: true, offline: false, status: 'verified_source', reason: '', uri,
    providerExpiry: null, validUntil: new Date(observedAtMs + RECONFIRM_MS).toISOString(),
    ...(verseTiming.length > 0 ? { verseTiming } : {}),
    provenance: {
      publisher: recording?.publisher ?? '錄音出版者未由目錄提供', edition: edition?.edition ?? `版本 ${versionId}`, recordingId: String(row.id),
      reference: formatReferenceZhTw(usfm),
      attribution: [recording?.copyrightNotice, `YouVersion 音訊目錄 · ${String(row.title)} · https://www.bible.com/audio-bible/${versionId}/${usfm}`].filter(Boolean).join('\n'),
    },
  };
}

/**
 * `probeImpl` asks each file for its first byte (a refused one is skipped). Production probes with `fetch`; a caller that
 * hands in its own `fetchImpl` probes only when it also hands in `probeImpl`, so a test's metadata stub is never asked for files.
 */
export function createChapterAudioResolver(options: { fetchImpl?: typeof fetch; probeImpl?: typeof fetch; now?: () => number; timeoutMs?: number } = {}) {
  const probeImpl = options.probeImpl ?? (options.fetchImpl ? null : fetch);
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => Date.now());
  const cache = new Map<string, { expiresAt: number; value: ContentCapability; checkedAt: number }>();
  const inflight = new Map<string, Promise<ContentCapability>>();
  /** What the catalogue answered, and whether a refused file made it hand out another format or recording. */
  async function query(versionId: number, usfm: string): Promise<{ value: ContentCapability; fallback: boolean }> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 8_000);
    try {
      const query = new URLSearchParams({ version_id: String(versionId), reference: usfm });
      const response = await fetchImpl(`${CHAPTER_AUDIO_ENDPOINT}?${query}`, { headers: { Accept: 'application/json' }, signal: controller.signal });
      if (Number(response.headers.get('content-length')) > MAX_METADATA_BYTES) { await response.body?.cancel(); return { value: unavailable(versionId, usfm, 'temporarily_unavailable'), fallback: false }; }
      const text = await response.text();
      if (Buffer.byteLength(text) > MAX_METADATA_BYTES) return { value: unavailable(versionId, usfm, 'temporarily_unavailable'), fallback: false };
      const payload = JSON.parse(text);
      // The file itself is asked for its first byte: a file the CDN refuses is skipped for the recording's next format,
      // then the next recording (光佑 2026-12-18「沒辦法按播放」: 女聲版 1310 mp3 answered 403 and its HLS 502; 27 played).
      const skipped = new Set<string>();
      for (;;) {
        const value = resolveChapterAudioMetadata(payload, versionId, usfm, now(), response.status, skipped);
        if (value.status !== 'verified_source' || !value.uri) return { value, fallback: skipped.size > 0 };
        if (!probeImpl || !(await fileRefused(probeImpl, value.uri))) return { value, fallback: skipped.size > 0 };
        skipped.add(value.uri);
        if (skipped.size > 6) return { value: unavailable(versionId, usfm, 'temporarily_unavailable'), fallback: true };
      }
    } catch { return { value: unavailable(versionId, usfm, 'temporarily_unavailable'), fallback: false }; }
    finally { clearTimeout(timeout); }
  }
  /**
   * True for an answer that says the file is not served (401/403/404/410, 5xx) and for no answer within three
   * seconds; a network error on our side (no connection at all) is not counted against the file.
   */
  async function fileRefused(probe: typeof fetch, uri: string): Promise<boolean> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    try {
      const response = await probe(uri, { headers: { Range: 'bytes=0-0' }, signal: controller.signal });
      await response.body?.cancel().catch(() => undefined);
      return [401, 403, 404, 410].includes(response.status) || response.status >= 500;
    } catch { return controller.signal.aborted; }
    finally { clearTimeout(timer); }
  }
  const resolve = async (versionId: number, reference: string): Promise<ContentCapability> => {
    const usfm = reference.trim().toUpperCase();
    if (!Number.isSafeInteger(versionId) || versionId < 1 || !/^[A-Z0-9]{2,5}\.[1-9][0-9]{0,2}$/.test(usfm)) return unavailable(versionId, usfm, 'temporarily_unavailable');
    const key = `${versionId}:${usfm}`;
    const cached = cache.get(key);
    if (cached && cached.expiresAt > now()) {
      // A file that played this morning may be refused by noon: asked again every half hour, dropped when refused.
      if (!probeImpl || !cached.value.uri || now() - cached.checkedAt < RECHECK_FILE_MS) return cached.value;
      if (!(await fileRefused(probeImpl, cached.value.uri))) { cached.checkedAt = now(); return cached.value; }
    }
    cache.delete(key);
    const pending = inflight.get(key); if (pending) return pending;
    const work = query(versionId, usfm).then(({ value, fallback }) => {
      if (value.status !== 'temporarily_unavailable') {
        if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
        // A fallback is kept for half an hour only, so the usual reading comes back once its file is served again.
        const until = cacheUntil(value, now());
        cache.set(key, { expiresAt: fallback ? Math.min(until, now() + RECHECK_FILE_MS) : until, value, checkedAt: now() });
      }
      return value;
    }).finally(() => inflight.delete(key));
    inflight.set(key, work); return work;
  };  return resolve;
}

/** A cached body must be re-confirmed before the app would reject it as EXPIRED. */
function cacheUntil(value: ContentCapability, nowMs: number): number {
  const bounds = [nowMs + CACHE_MS, value.validUntil ? Date.parse(value.validUntil) - CACHE_MARGIN_MS : NaN, value.providerExpiry ? Date.parse(value.providerExpiry) - CACHE_MARGIN_MS : NaN].filter((n) => Number.isFinite(n));
  return Math.min(...bounds);
}

/** Warm the metadata cache for the given chapters × versions with bounded concurrency; failures are ignored. */
export async function prewarmChapterAudio(resolve: (versionId: number, reference: string) => Promise<ContentCapability>, versionIds: readonly number[], usfms: readonly string[], concurrency = 2): Promise<number> {
  const pairs = usfms.flatMap((usfm) => versionIds.map((versionId) => ({ versionId, usfm })));
  let index = 0; let done = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, pairs.length) }, async () => {
    while (index < pairs.length) {
      const pair = pairs[index++];
      try { await resolve(pair.versionId, pair.usfm); done++; } catch { /* best effort */ }
    }
  }));
  return done;
}
