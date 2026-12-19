import { Q_VERIFY } from '@/lib/normalize-stratz';
import type { AccountId } from '@/lib/types';

export interface StratzClient {
  query<T>(query: string, variables: Record<string, unknown>): Promise<T>;
}
export class StratzError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'StratzError';
  }
}
/** STRATZ answered 401/403: the token is invalid, expired or revoked. */
export class StratzAuthError extends StratzError {
  constructor(status: number) {
    super(status, 'STRATZ: token rejected (HTTP ' + status + ')');
    this.name = 'StratzAuthError';
  }
}

const API = 'https://api.stratz.com/graphql';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The User-Agent STRATZ asks for is added by the extension's declarativeNetRequest rule;
// browsers do not let fetch set it. Error messages never include the token or response bodies.
export function createStratzClient(opts: {
  token: string;
  fetch?: typeof fetch;
  gapMs?: number;
  retryDelayMs?: number;
  maxRetries?: number;
}): StratzClient {
  const { token, gapMs = 250, retryDelayMs = 2000, maxRetries = 4 } = opts;
  const doFetch = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  let nextSlot = 0;

  async function throttle() {
    const now = Date.now();
    const wait = Math.max(0, nextSlot - now);
    nextSlot = Math.max(now, nextSlot) + gapMs;
    if (wait) await sleep(wait);
  }

  return {
    async query<T>(query: string, variables: Record<string, unknown>): Promise<T> {
      for (let attempt = 0; ; attempt++) {
        await throttle();
        const r = await doFetch(API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ query, variables }),
        });
        if (r.status === 429) {
          if (attempt < maxRetries) {
            await sleep(retryDelayMs * (attempt + 1));
            continue;
          }
          throw new StratzError(429, 'STRATZ rate limit reached. Try again in a minute.');
        }
        if (r.status === 401 || r.status === 403) throw new StratzAuthError(r.status);
        const j = (await r.json().catch(() => null)) as { data?: T; errors?: { message?: string }[] } | null;
        if (r.ok && j?.data) return j.data;
        const errs = (j?.errors ?? []).map((e) => e.message).filter(Boolean).join('; ');
        throw new StratzError(r.status, 'STRATZ: ' + (errs || 'HTTP ' + r.status));
      }
    },
  };
}

export type VerifyResult = { ok: true; name: string | null; hasMatches: boolean } | { ok: false; reason: 'invalid' | 'network' };

/** One small query to check a token before saving it. Never throws. */
export async function verifyToken(token: string, accountId: AccountId, fetchImpl?: typeof fetch): Promise<VerifyResult> {
  const client = createStratzClient({ token, fetch: fetchImpl, gapMs: 0, maxRetries: 1 });
  try {
    const d = await client.query<{ player: { steamAccount: { name?: string | null } | null; matches?: { id: number }[] | null } | null }>(
      Q_VERIFY,
      { id: Number(accountId) },
    );
    return { ok: true, name: d.player?.steamAccount?.name ?? null, hasMatches: !!d.player?.matches?.length };
  } catch (e) {
    // Only 401/403 means the token itself is bad; rate limits and outages are worth retrying.
    return { ok: false, reason: e instanceof StratzAuthError ? 'invalid' : 'network' };
  }
}
