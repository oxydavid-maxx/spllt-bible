import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildAnnouncement, type Announcement } from './build';
import { contentOf } from './content';
import { linkAccess } from './fetch';
import { dropLinksNeedingSignIn } from './linkAccess';
import { reviewAnnouncement } from './review';
import { publishAnnouncement } from './publisher';

/**
 * The weekly job, run twice: Sunday morning once the deck is up, Tuesday morning once the recording
 * has been posted. Both runs build the same file; the Tuesday one simply finds more in the folder.
 *
 * Each changed week gets one cheap content-classification call; unchanged inputs reuse its cache.
 * The existing structural review still runs before publication; dry runs never publish or read the
 * default publication checkout (an explicit isolated fallback directory remains supported).
 */

// A checkout of the public repo on `main`, kept apart from this working tree so publishing a notice
// never depends on what branch development happens to be on. It lives under the machine-state
// worktrees capsule because C:\dev only admits the roots the dev-layout registry lists, and a second
// checkout of an application repo is not one of them.
const REPO = process.env.QINGMU_ANNOUNCE_REPO ?? 'C:/dev/machine/worktrees/qingmu-publish';

function taipeiToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date());
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

/** Archived speakers fill missing schedule rows; unreadable/empty copies are not evidence. */
function previousWeek(week: string, fallbackFiles: Map<string, string | null>): Announcement['past'][number] | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return null;
  // Preserve the history currently shown to members before consulting an older weekly archive.
  for (const name of ['latest.json', `${week.replace(/-/g, '')}.json`]) {
    const path = `announcements/${name}`;
    let raw: string | null = null;
    try { raw = readFileSync(join(REPO, path), 'utf8'); } catch { /* A missing copy may have another fallback. */ }
    // Bind the first read, including a missing/empty primary copy that led to the archive.
    if (!fallbackFiles.has(path)) fallbackFiles.set(path, raw);
    if (raw === null) continue;
    try {
      const prior = JSON.parse(raw) as Announcement;
      const item = prior.week === week ? prior.sermon : prior.past?.find((entry) => entry.week === week);
      if (!item) continue;
      const text = (value: unknown) => typeof value === 'string' && value.trim() ? value : null;
      const sermonSlides = text(item.sermonSlides);
      const sessions = prior.week === week ? prior.sessions : ('sessions' in item ? item.sessions : undefined);
      const result = {
        ...(Array.isArray(sessions) ? { sessions } : {}),
        week, title: text(item.title), speaker: text(item.speaker),
        audio: text(item.audio), slides: text(item.slides), transcript: text(item.transcript),
        ...(sermonSlides ? { sermonSlides } : {}),
      };
      if (result.audio || result.slides || sermonSlides || result.transcript || result.sessions?.some(session => session.audio || session.slides || session.sermonSlides || session.transcript || session.materials?.length)) return result;
    } catch { /* Try the other last-good copy; a broken cache must never invent a week. */ }
  }
  return null;
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const dryRun = argv.includes('--dry-run');
  const skipReview = argv.includes('--skip-review');
  const dateFlag = argv.indexOf('--date');
  const today = dateFlag >= 0 ? argv[dateFlag + 1] : taipeiToday();

  const fallbackFiles = new Map<string, string | null>();
  const { announcement, reason, warnings, signupCheck, deckUnreadable } = await buildAnnouncement({ today, ...(!dryRun || process.env.QINGMU_ANNOUNCE_REPO ? { previousWeek: (week: string) => previousWeek(week, fallbackFiles) } : {}) });
  // Every run says what it decided about the sign-up link, so a stale or missing one shows in the log.
  if (signupCheck) process.stdout.write(`SIGNUP: ${signupCheck}\n`);
  if (!announcement) {
    process.stdout.write(`NOT PUBLISHED: ${reason}\n`);
    return 1;
  }
  // The deck could not be read, so it could not confirm the sign-up link. Rather than drop a link
  // that is already out for the same gathering (the reason this used to withhold the whole notice,
  // 2026-09-22), keep the published one; with none published there is simply no 報名 button.
  if (deckUnreadable && announcement.next && !announcement.next.signup) {
    try {
      const published = JSON.parse(readFileSync(join(REPO, 'announcements/latest.json'), 'utf8')) as Announcement;
      if (published.next?.signup && published.next.date === announcement.next.date) {
        announcement.next.signup = published.next.signup;
        process.stdout.write(`SIGNUP: kept the published link for ${announcement.next.date}\n`);
      }
    } catch { /* nothing published yet */ }
  }
  for (const warning of await dropLinksNeedingSignIn(announcement, linkAccess)) process.stdout.write(`NOT LINKED: ${warning}\n`);

  const json = `${JSON.stringify(announcement, null, 2)}\n`;
  if (dryRun) {
    process.stdout.write(json);
    return 0;
  }

  for (const warning of warnings ?? []) process.stdout.write(`USING LAST GOOD: ${warning}\n`);

  // Classification uses the cheap capability binding; the structural review stays separate.
  // Most days nothing changed: compare with
  // what is already published first, and ask only about a file that would actually go out.
  let published: string | null = null;
  try { published = contentOf(JSON.parse(readFileSync(join(REPO, 'announcements/latest.json'), 'utf8')) as Announcement); } catch { /* none yet */ }
  const unchanged = published === contentOf(announcement);
  if (!skipReview && !unchanged) {
    const verdict = await reviewAnnouncement(announcement);
    if (!verdict.sensible) {
      // Refusing to publish is the safe failure: last week's file stays, which is stale but true.
      process.stdout.write(`NOT PUBLISHED: review said ${verdict.reason ?? 'no'}\n`);
      return 1;
    }
  }

  const result = publishAnnouncement(REPO, announcement, { fallbackFiles });
  process.stdout.write(`${result === 'published' ? 'PUBLISHED' : 'NO CHANGE for'} ${announcement.week}\n`);
  return 0;
}

main().then((code) => { process.exitCode = code; }, (error: unknown) => {
  process.stdout.write(`FAILED: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
