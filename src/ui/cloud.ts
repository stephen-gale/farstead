// Saving progress to GitHub, so it carries across devices. Everything the game keeps in this browser (the character,
// the lifetime stats, any run in progress and the other characters) goes into one file, progress.json, on the repo's `saves` branch. With a
// token linked, the game uploads when you pause, leave the app, finish a quest or a run, or change your character, and
// when opened it loads the GitHub copy if that's newer than this device's. "Newer" is a save counter that goes up with
// every save, so a wrong clock on one device can't decide it.
import { AuthError, getFile, getToken, putFile } from './github';

export const FILE = 'progress.json';
/** The browser keys that make up a save. */
const KEYS = { character: 'warrior-character', stats: 'warrior-stats', run: 'warrior-run', roster: 'warrior-roster', account: 'warrior-account' } as const;
const REV = 'warrior-save-rev', SAVED_AT = 'warrior-saved-at', PUSHED_AT = 'warrior-pushed-at';

export interface Bundle { v: 1; rev: number; savedAt: string; character: string | null; stats: string | null; run: string | null; /** The other characters. */ roster?: string | null; /** Account-wide stats. */ account?: string | null }

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage unavailable */ }
};

export const localRev = () => Number(read(REV)) || 0;
export const lastPushedAt = () => read(PUSHED_AT);

/** This device's save, as one bundle. */
export const localBundle = (): Bundle => ({ v: 1, rev: localRev(), savedAt: read(SAVED_AT) ?? new Date(0).toISOString(),
  character: read(KEYS.character), stats: read(KEYS.stats), run: read(KEYS.run), roster: read(KEYS.roster), account: read(KEYS.account) });

/** A bundle from GitHub's copy, or null if it isn't one. */
export function parseBundle(text: string): Bundle | null {
  try {
    const b = JSON.parse(text) as Bundle;
    if (b?.v !== 1 || typeof b.savedAt !== 'string') return null;
    const str = (x: unknown) => (typeof x === 'string' ? x : null);
    return { v: 1, rev: typeof b.rev === 'number' ? b.rev : 0, savedAt: b.savedAt, character: str(b.character), stats: str(b.stats), run: str(b.run), roster: str(b.roster), account: str(b.account) };
  } catch { return null; }
}

/** Replace this device's save with a bundle (the caller reloads the game afterwards). */
export function applyBundle(b: Bundle) {
  write(KEYS.character, b.character); write(KEYS.stats, b.stats); write(KEYS.run, b.run);
  if (b.roster !== undefined) write(KEYS.roster, b.roster);
  if (b.account) write(KEYS.account, b.account); // (an older save without one keeps this device's)
  write(SAVED_AT, b.savedAt); write(REV, String(b.rev));
}

export type SyncResult = 'saved' | 'no-token' | 'bad-token' | 'failed';
let listener: (r: SyncResult) => void = () => {};
/** Hear about uploads finishing (for a status line). */
export const onSync = (fn: (r: SyncResult) => void) => { listener = fn; };

let queue: Promise<SyncResult> = Promise.resolve('saved');
let pushedRev = -1;
/** Upload this device's save now (one at a time: a second waits for the first, then sends the latest). Nothing is
 *  sent if nothing's changed since the last upload. */
export function pushNow(force = false): Promise<SyncResult> {
  clearTimeout(timer);
  queue = queue.then(() => upload(force), () => upload(force));
  return queue;
}

async function upload(force: boolean): Promise<SyncResult> {
  const token = getToken();
  if (!token) return 'no-token';
  const b = localBundle();
  if (!force && b.rev === pushedRev) return 'saved';
  try {
    await putFile(token, FILE, JSON.stringify(b), `Save progress (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`);
    pushedRev = b.rev;
    write(PUSHED_AT, new Date().toISOString());
    listener('saved');
    return 'saved';
  } catch (e) {
    const r = e instanceof AuthError ? 'bad-token' : 'failed';
    listener(r);
    return r;
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Something was saved in this browser: count it. With `push`, upload a few seconds later (one upload for a burst of
 *  changes); otherwise it goes up with the next upload. */
export function markSaved(push = false) {
  write(SAVED_AT, new Date().toISOString());
  write(REV, String(localRev() + 1));
  if (!push || !getToken()) return;
  clearTimeout(timer);
  timer = setTimeout(() => void pushNow(), 3000);
}

/** GitHub's copy, if there is one. */
export async function pullBundle(): Promise<Bundle | null> {
  const token = getToken();
  if (!token) return null;
  const f = await getFile(token, FILE);
  return f ? parseBundle(f.text) : null;
}

/** Is GitHub's copy newer than this device's (saved more times)? */
export const isNewer = (remote: Bundle, rev = localRev()) => remote.rev > rev;
