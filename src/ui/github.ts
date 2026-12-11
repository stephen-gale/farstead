// GitHub access for saving progress to the repo's `saves` branch, using this device's fine-grained token
// (Contents: read and write, on stephen-gale/farstead). The token is kept in this browser only, never in the repo.

export const REPO = 'stephen-gale/farstead';
export const BRANCH = 'saves';
const TOKEN_KEY = 'warrior-github-token';
const API = 'https://api.github.com';

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage unavailable */ }
};

export const getToken = () => read(TOKEN_KEY);
/** Set (or with null, forget) this device's token. */
export const setToken = (token: string | null) => write(TOKEN_KEY, token?.trim() || null);

export class AuthError extends Error {}

export async function gh(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(API + path, {
    ...init,
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...init.headers },
  });
  if (r.status === 401 || r.status === 403) throw new AuthError(String(r.status));
  return r;
}

export const b64 = (text: string) => btoa(Array.from(new TextEncoder().encode(text), b => String.fromCharCode(b)).join(''));
export const unb64 = (data: string) => new TextDecoder().decode(Uint8Array.from(atob(data.replace(/\s/g, '')), c => c.charCodeAt(0)));

/** Check a token before keeping it: can it read and write this repo? */
export async function checkToken(token: string): Promise<'ok' | 'bad-token' | 'no-access' | 'offline'> {
  try {
    const r = await gh(token.trim(), `/repos/${REPO}`);
    if (r.status === 404) return 'no-access';
    if (!r.ok) return 'offline';
    const repo = (await r.json()) as { permissions?: { push?: boolean } };
    return repo.permissions?.push === false ? 'no-access' : 'ok';
  } catch (e) {
    return e instanceof AuthError ? 'bad-token' : 'offline';
  }
}

/** Make the `saves` branch (from main) the first time. */
async function createBranch(token: string) {
  const main = await gh(token, `/repos/${REPO}/git/ref/heads/main`);
  if (!main.ok) throw new Error(`GitHub ${main.status}`);
  const { object } = (await main.json()) as { object: { sha: string } };
  const r = await gh(token, `/repos/${REPO}/git/refs`, { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${BRANCH}`, sha: object.sha }) });
  if (!r.ok && r.status !== 422) throw new Error(`GitHub ${r.status}`); // 422: it already exists
}

/** A file on the saves branch, or null if it isn't there yet. */
export async function getFile(token: string, path: string): Promise<{ text: string; sha: string } | null> {
  const r = await gh(token, `/repos/${REPO}/contents/${path}?ref=${BRANCH}`, { cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  const j = (await r.json()) as { content: string; sha: string };
  shas.set(path, j.sha);
  return { text: unb64(j.content), sha: j.sha };
}

// Each file's version (sha) from our last read or write. GitHub's read can lag just after a write, so a fresh read may
// still give the old sha; remembering the one our write returned avoids that conflict.
const shas = new Map<string, string>();
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Write a file on the saves branch (creating the branch the first time). Retries if it changed underneath us. */
export async function putFile(token: string, path: string, text: string, message: string) {
  const put = (sha?: string) => gh(token, `/repos/${REPO}/contents/${path}`, {
    method: 'PUT',
    body: JSON.stringify({ message, content: b64(text), branch: BRANCH, ...(sha ? { sha } : {}) }),
  });
  let sha = shas.get(path) ?? (await getFile(token, path).catch(() => null))?.sha;
  for (let tries = 0; ; tries++) {
    const r = await put(sha);
    if (r.ok) {
      const j = (await r.json().catch(() => null)) as { content?: { sha?: string } } | null;
      if (j?.content?.sha) shas.set(path, j.content.sha); else shas.delete(path);
      return;
    }
    if (tries >= 3 || ![404, 409, 422].includes(r.status)) throw new Error(`GitHub ${r.status}`);
    if (tries === 0 && r.status !== 409) await createBranch(token).catch(() => {});
    // Stale or missing sha: read it again (after a moment, as GitHub may lag) and retry.
    shas.delete(path);
    await wait(400 * (tries + 1));
    sha = (await getFile(token, path).catch(() => null))?.sha;
  }
}
