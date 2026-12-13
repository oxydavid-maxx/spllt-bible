/**
 * The network side of the weekly job. No credentials anywhere in this file, and that is deliberate:
 * everything it reaches is already link-readable, so the job can run from a scheduled task without
 * anybody minting a key for it or a key expiring quietly six months later.
 */

const TIMEOUT_MS = 60_000;

/**
 * Why the most recent get() came back null (HTTP status, sign-in page, timeout), for the run log.
 * 12/06–12/12 the 報告 deck failed seven mornings in a row and the log said only DECK_UNREACHABLE,
 * so by the time anyone looked the reason was gone.
 */
let lastFailure = '';
export function lastFetchFailure(): string { return lastFailure; }

/** Follow public export redirects, but never open an identity/login page. */
async function anonymousGet(url: string, signal: AbortSignal): Promise<Response> {
  for (let redirects = 0; redirects < 8; redirects++) {
    const target = new URL(url);
    if (target.hostname === 'accounts.google.com' || !['https:', 'http:'].includes(target.protocol)) return new Response(null, { status: 401 });
    const response = await fetch(url, { redirect: 'manual', signal });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get('location');
    await response.body?.cancel().catch(() => undefined);
    if (!location) return new Response(null, { status: 502 });
    url = new URL(location, url).href;
  }
  return new Response(null, { status: 502 });
}

/** null means transport/HTTP failure. A successfully fetched empty body remains ''/an empty Buffer. */
async function get(url: string, kind: 'text' | 'binary'): Promise<string | Buffer | null> {
  lastFailure = '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await anonymousGet(url, controller.signal);
    if (!response.ok) {
      lastFailure = response.status === 401 ? 'asks for a Google sign-in' : `HTTP ${response.status}`;
      return null;
    }
    if (kind === 'text') return await response.text();
    return Buffer.from(await response.arrayBuffer());
  } catch (error) {
    lastFailure = controller.signal.aborted ? `no answer in ${TIMEOUT_MS / 1000} s` : `network error: ${error instanceof Error ? error.message : String(error)}`;
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A folder's contents through Drive's embedded view.
 *
 * Undocumented, and the one part of this job that could stop working without warning. It is used
 * only here; the app never touches it, because the app reads the published JSON instead. So the
 * blast radius of Google changing this is "the Tuesday run logs a failure", not "the phone breaks".
 */
export async function fetchFolderHtml(folderId: string): Promise<string | null> {
  return await get(`https://drive.google.com/embeddedfolderview?id=${folderId}#list`, 'text') as string | null;
}

/** A sign-up form's public page (forms.gle short links redirect to it), read only for the dates it states. */
export async function fetchFormText(url: string): Promise<string | null> {
  return await get(url, 'text') as string | null;
}

/** Whether a link opens for someone who is not signed in to Google, the way most members open it. */
export async function linkAccess(url: string): Promise<'open' | 'needs-sign-in' | 'missing' | 'unknown'> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await anonymousGet(url, controller.signal);
    await response.body?.cancel().catch(() => undefined);
    if (new URL(response.url).hostname === 'accounts.google.com' || response.status === 401 || response.status === 403) return 'needs-sign-in';
    if (response.status === 404) return 'missing';
    return response.ok ? 'open' : 'unknown';
  } catch {
    return 'unknown';
  } finally {
    clearTimeout(timer);
  }
}

/** Plain text of a Google Slides deck. */
export async function fetchSlidesText(fileId: string): Promise<string | null> {
  return await get(`https://docs.google.com/presentation/d/${fileId}/export/txt`, 'text') as string | null;
}

/** Plain text of a Google Doc. */
export async function fetchDocText(fileId: string): Promise<string | null> {
  return await get(`https://docs.google.com/document/d/${fileId}/export?format=txt`, 'text') as string | null;
}

/** A whole workbook, so a tab can be addressed by the name a person sees. */
export async function fetchWorkbook(fileId: string): Promise<Buffer | null> {
  return await get(`https://docs.google.com/spreadsheets/d/${fileId}/export?format=xlsx`, 'binary') as Buffer | null;
}

/** An uploaded binary — a .pptx that was never converted, for instance. */
export async function fetchDriveFile(fileId: string): Promise<Buffer | null> {
  return await get(`https://drive.google.com/uc?export=download&id=${fileId}`, 'binary') as Buffer | null;
}
