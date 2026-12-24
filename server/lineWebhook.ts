import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LineImage } from './bulletins';
import { DEVOTIONAL_SECTION_NAMES, readDevotionalPost, type DevotionalRejection } from './devotional';
import type { LineGroupDirectory } from './lineGroups';

/**
 * Receives the pastor's daily 靈修 from the church's LINE group the moment it is posted (between about 5:30 and
 * 7:30 every morning), instead of someone copying it by hand. LINE forwards every message in every group the bot
 * is in; only the 「竹科靈糧堂訊息公布欄」 group's are taken (server/lineGroups.ts, 2026-10-20). From that group, a
 * text that the 靈修 reader parses (server/devotional.ts) is written as that day's YYYYMMDD.txt, and a photo goes
 * to the 週刊 collector (server/bulletins.ts), which keeps only a set of A4 pages. A Google Form link opens the day's
 * 答題 when it is one of the church's quiz forms (2026-12-24); only the form's address is kept. A photo from any other group is
 * never downloaded and its text never stored. Everything else is dropped: not stored, not logged. The bot never
 * replies or posts.
 *
 * LINE signs each delivery with the channel secret (X-Line-Signature = base64 HMAC-SHA256 of the raw body,
 * https://developers.line.biz/en/docs/messaging-api/verify-webhook-signature/); unsigned requests get 401.
 */

export const LINE_WEBHOOK_PATH = '/api/line/webhook';
/** LINE batches events, each text at most 5,000 characters; anything near this is not from LINE. */
export const LINE_WEBHOOK_BODY_LIMIT = 256 * 1024;
// A post that looks like the pastor's is worth a note when it fails to parse, so a format change is noticed.
const LOOKS_LIKE_DEVOTIONAL = /^\s*📖|溪邊的樹|背誦經文/u;

export interface LineWebhookConfig {
  channelSecret: string;
  devotionalDir: string;
  /** Which group an event came from (server/lineGroups.ts); only the 公布欄's 靈修 and 週刊 are taken. */
  groups: Pick<LineGroupDirectory, 'purposeOf'>;
  log?: (line: string) => void;
  /** A day's file was written or corrected (the server prepares its audio); not awaited. */
  onSaved?: (date: string) => void;
  /** A photo posted in the 公布欄 group (the 週刊, server/bulletins.ts); not awaited, so LINE is answered at once. */
  onImage?: (image: LineImage) => Promise<void>;
  /**
   * A post that looks like the 靈修 but cannot be shown (2026-12-07). Its text is kept in .rejected/ beside the days'
   * files and this tells the admins at once, instead of a reader noticing the day is missing; not awaited.
   */
  onRejected?: (rejection: { reason: DevotionalRejection | 'UNREADABLE'; date: string | null }) => void;
  /** A 公布欄 text carrying a Google Form link: the day's 答題 (server/quizResponses.ts); not awaited. */
  onFormLink?: (message: string, at: Date) => Promise<void>;
  /** A day saved with fewer than the usual three sections: shown as posted, and the admins hear which are missing. */
  onPartial?: (partial: { date: string; missing: string[] }) => void;
}

export interface LineDelivery {
  rawBody: Buffer;
  signature: string | undefined;
}

export function readLineChannelSecret(file: string | undefined): string | null {
  if (!file?.trim()) return null;
  try {
    const secret = (JSON.parse(readFileSync(file.trim(), 'utf8')) as { channelSecret?: unknown }).channelSecret;
    return typeof secret === 'string' && /^[0-9a-f]{32}$/.test(secret) ? secret : null;
  } catch {
    return null;
  }
}

function signedByLine(secret: string, rawBody: Buffer, signature: string | undefined): boolean {
  if (!signature) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const given = Buffer.from(signature, 'base64');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

interface LineEvent {
  type?: unknown;
  timestamp?: unknown;
  source?: { type?: unknown; groupId?: unknown; userId?: unknown };
  message?: { type?: unknown; text?: unknown; id?: unknown; contentProvider?: { type?: unknown } };
}

function groupImage(event: LineEvent): LineImage | null {
  const message = event.message;
  if (event.type !== 'message' || event.source?.type !== 'group' || message?.type !== 'image' || typeof message.id !== 'string') return null;
  // Only a photo sent from LINE itself can be downloaded; one linked from elsewhere has no content to fetch.
  if (message.contentProvider?.type !== 'line') return null;
  return {
    messageId: message.id,
    timestamp: typeof event.timestamp === 'number' ? event.timestamp : Date.now(),
    ...(typeof event.source.userId === 'string' ? { senderId: event.source.userId } : {}),
  };
}

export function createLineWebhook(config: LineWebhookConfig) {
  const log = config.log ?? ((line: string) => console.log(line));

  async function save(message: string): Promise<void> {
    const text = message.trim();
    const reading = readDevotionalPost(text);
    if (!reading || 'rejected' in reading) {
      const reason = reading ? reading.rejected : 'UNREADABLE';
      const date = reading ? reading.date : null;
      log(`LINE_DEVOTIONAL_REJECTED reason=${reason}${date ? ` date=${date}` : ''}`);
      try {
        const dir = join(config.devotionalDir, '.rejected');
        await mkdir(dir, { recursive: true });
        await writeFile(join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${reason}.txt`), text, 'utf8');
      } catch { log('LINE_DEVOTIONAL_REJECTED_NOT_KEPT'); }
      try { config.onRejected?.({ reason, date }); } catch { /* Telling the admins never changes what LINE is told. */ }
      return;
    }
    const { post } = reading;
    const target = join(config.devotionalDir, `${post.date.replace(/-/g, '')}.txt`);
    const previous = await readFile(target, 'utf8').catch(() => null);
    if (previous === text) {
      log(`LINE_DEVOTIONAL_UNCHANGED date=${post.date}`);
      return;
    }
    await mkdir(config.devotionalDir, { recursive: true });
    // Written beside the target and renamed over it, so the reader never sees half a post.
    const partial = `${target}.${randomUUID()}.partial`;
    await writeFile(partial, text, 'utf8');
    await rename(partial, target);
    log(`LINE_DEVOTIONAL_SAVED date=${post.date}`);
    const missing = DEVOTIONAL_SECTION_NAMES.filter((heading) => !post.sections.some((section) => section.heading === heading));
    if (missing.length > 0) {
      log(`LINE_DEVOTIONAL_PARTIAL date=${post.date} sections=${post.sections.length}`);
      try { config.onPartial?.({ date: post.date, missing }); } catch { /* Telling the admins never changes what LINE is told. */ }
    }
    try { config.onSaved?.(post.date); } catch { /* Audio preparation never changes what LINE is told. */ }
  }

  return async function receive(delivery: LineDelivery): Promise<{ status: number; body: Record<string, unknown> }> {
    if (!signedByLine(config.channelSecret, delivery.rawBody, delivery.signature)) return { status: 401, body: { error: 'LINE_SIGNATURE_INVALID' } };
    let events: unknown;
    try { events = (JSON.parse(delivery.rawBody.toString('utf8')) as { events?: unknown }).events; } catch { return { status: 400, body: { error: 'INVALID_JSON' } }; }
    for (const event of Array.isArray(events) ? events as LineEvent[] : []) {
      const groupId = event?.source?.type === 'group' && typeof event.source.groupId === 'string' ? event.source.groupId : null;
      // Not from a group, or the bot was just removed from it (nothing left to ask LINE about).
      if (!groupId || event.type === 'leave') continue;
      // Any event from a group not seen before (a join included) has LINE asked for the group's name, once.
      if (await config.groups.purposeOf(groupId) !== 'bulletin-board') continue;
      const image = config.onImage ? groupImage(event) : null;
      if (image) { void config.onImage!(image).catch(() => log('LINE_BULLETIN_FAILED')); continue; }
      if (event.type !== 'message' || event.message?.type !== 'text' || typeof event.message.text !== 'string') continue;
      if (config.onFormLink && /https:\/\/(?:forms\.gle|docs\.google\.com\/forms)\//.test(event.message.text)) void config.onFormLink(event.message.text, new Date(typeof event.timestamp === 'number' ? event.timestamp : Date.now())).catch(() => log('LINE_QUIZ_LINK_FAILED'));
      if (!LOOKS_LIKE_DEVOTIONAL.test(event.message.text)) continue;
      await save(event.message.text);
    }
    return { status: 200, body: { ok: true } };
  };
}
