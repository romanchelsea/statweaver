import { describe, expect, it, vi } from 'vitest';
import { createStratzClient, StratzAuthError, StratzError, verifyToken } from './stratz';

const TOKEN = 'tok-secret-123';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function client(responses: Response[], opts: { gapMs?: number } = {}) {
  const calls: { url: string; init: RequestInit; at: number }[] = [];
  const fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init!, at: Date.now() });
    const r = responses.shift();
    if (!r) throw new Error('no more responses');
    return r;
  });
  return { calls, c: createStratzClient({ token: TOKEN, fetch, gapMs: opts.gapMs ?? 0, retryDelayMs: 1 }) };
}

async function rejection(p: Promise<unknown>): Promise<Error> {
  try {
    await p;
  } catch (e) {
    return e as Error;
  }
  throw new Error('expected a rejection');
}

describe('createStratzClient', () => {
  it('POSTs the query to the STRATZ GraphQL endpoint with the bearer token', async () => {
    const { c, calls } = client([json(200, { data: { x: 1 } })]);
    await expect(c.query('query { x }', { id: 5 })).resolves.toEqual({ x: 1 });
    expect(calls[0].url).toBe('https://api.stratz.com/graphql');
    expect(calls[0].init.method).toBe('POST');
    expect(new Headers(calls[0].init.headers).get('Authorization')).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ query: 'query { x }', variables: { id: 5 } });
  });

  it('spaces requests at least gapMs apart', async () => {
    const { c, calls } = client([json(200, { data: {} }), json(200, { data: {} })], { gapMs: 60 });
    await Promise.all([c.query('a', {}), c.query('b', {})]);
    expect(calls[1].at - calls[0].at).toBeGreaterThanOrEqual(55);
  });

  it('retries 429 responses', async () => {
    const { c, calls } = client([json(429, {}), json(429, {}), json(200, { data: { ok: true } })]);
    await expect(c.query('q', {})).resolves.toEqual({ ok: true });
    expect(calls).toHaveLength(3);
  });

  it('gives up after maxRetries 429 responses', async () => {
    const { c, calls } = client(Array.from({ length: 5 }, () => json(429, {})));
    const e = await rejection(c.query('q', {}));
    expect(e).toBeInstanceOf(StratzError);
    expect((e as StratzError).status).toBe(429);
    expect(calls).toHaveLength(5);
  });

  it.each([401, 403])('reports %i as an auth error', async (status) => {
    const { c } = client([json(status, { message: 'nope' })]);
    const e = await rejection(c.query('q', {}));
    expect(e).toBeInstanceOf(StratzAuthError);
    expect((e as StratzError).status).toBe(status);
  });

  it('uses data when the response also has partial errors', async () => {
    const { c } = client([json(200, { data: { x: 1 }, errors: [{ message: 'partial' }] })]);
    await expect(c.query('q', {})).resolves.toEqual({ x: 1 });
  });

  it('rejects with the GraphQL error messages when there is no data', async () => {
    const { c } = client([json(200, { errors: [{ message: 'bad' }, { message: 'worse' }] })]);
    const e = await rejection(c.query('q', {}));
    expect(e).toBeInstanceOf(StratzError);
    expect(e.message).toBe('STRATZ: bad; worse');
  });

  it('rejects other HTTP errors with the status', async () => {
    const { c } = client([new Response('oops', { status: 500 })]);
    const e = await rejection(c.query('q', {}));
    expect(e.message).toBe('STRATZ: HTTP 500');
  });

  it('never puts the token in an error', async () => {
    const cases = [
      json(401, { message: `bad token ${TOKEN}` }),
      json(200, { errors: [{ message: 'x' }] }),
      new Response('oops', { status: 500 }),
    ];
    for (const r of cases) {
      const { c } = client([r]);
      const e = await rejection(c.query('q', {}));
      expect(String(e)).not.toContain(TOKEN);
      expect(JSON.stringify(e)).not.toContain(TOKEN);
    }
  });
});

describe('verifyToken', () => {
  const fetchOf = (r: Response | Error) =>
    vi.fn<(url: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () =>
      r instanceof Error ? Promise.reject(r) : r,
    );

  it('reports whether this token can see any of the account\'s matches', async () => {
    const f = fetchOf(json(200, { data: { player: { steamAccount: { name: 'Owner' }, matches: [{ id: 1 }] } } }));
    await expect(verifyToken(TOKEN, '123', f)).resolves.toEqual({ ok: true, name: 'Owner', hasMatches: true });
    const body = JSON.parse(String(f.mock.calls[0][1]?.body));
    expect(body.variables).toEqual({ id: 123 });
    // matchCount is a public total; only the match list shows what this token unlocks.
    expect(body.query).toContain('matches(request: { take: 1 })');
    expect(body.query).not.toContain('matchCount');
  });

  it('reports no visible matches for an empty list or a missing player', async () => {
    const empty = fetchOf(json(200, { data: { player: { steamAccount: { name: 'B' }, matches: [] } } }));
    await expect(verifyToken(TOKEN, '123', empty)).resolves.toEqual({ ok: true, name: 'B', hasMatches: false });
    const missing = fetchOf(json(200, { data: { player: null } }));
    await expect(verifyToken(TOKEN, '123', missing)).resolves.toEqual({ ok: true, name: null, hasMatches: false });
  });

  it('reports a rejected token as invalid', async () => {
    await expect(verifyToken(TOKEN, '123', fetchOf(json(401, {})))).resolves.toEqual({ ok: false, reason: 'invalid' });
  });

  it('reports a failed request as a network problem', async () => {
    await expect(verifyToken(TOKEN, '123', fetchOf(new TypeError('Failed to fetch')))).resolves.toEqual({
      ok: false,
      reason: 'network',
    });
  });
});
