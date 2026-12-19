import { describe, expect, it } from 'vitest';
import matchesFixture from './__fixtures__/stratz-matches.json';
import { createDb } from '@/lib/db';
import type { StratzMatch } from '@/lib/normalize-stratz';
import type { OpenDotaClient } from '@/lib/opendota';
import { StratzAuthError, type StratzClient } from '@/lib/stratz';
import { fetchStratzHistory } from '@/lib/sync-stratz';
import { DAY, STRATZ_EMPTY_MESSAGE, TOKEN_EXPIRED_MESSAGE, syncAccount } from '@/lib/sync';

const OWNER = '123456789';
const NOW = 1_800_000_000_000;
const sec = NOW / 1000;
const template = matchesFixture.player.matches[0] as StratzMatch;
const match = (id: number, start: number): StratzMatch => ({ ...template, id, startDateTime: start });

/** Serves `matches` (newest first) in take/skip pages; can be told to fail with an auth error. */
function fakeStratz(matches: StratzMatch[], opts: { authError?: boolean; nullMatchesAt?: number } = {}) {
  const pages: number[] = [];
  const client: StratzClient = {
    async query<T>(_q: string, v: Record<string, unknown>): Promise<T> {
      if (opts.authError) throw new StratzAuthError(401);
      const skip = v.skip as number;
      const take = v.take as number;
      pages.push(skip);
      const page = skip === opts.nullMatchesAt ? null : matches.slice(skip, skip + take);
      return { player: { steamAccount: matchesFixture.player.steamAccount, matches: page } } as T;
    },
  };
  return { client, pages };
}

const noOpenDota: OpenDotaClient = {
  get: async (path: string) => {
    throw new Error('OpenDota should not be called: ' + path);
  },
};
const history = (n: number, newest: number) => Array.from({ length: n }, (_, i) => match(9000 - i, newest - i * 3600));
const fresh = () => createDb('test-' + crypto.randomUUID());

describe('fetchStratzHistory', () => {
  it('pages until a short page', async () => {
    const { client, pages } = fakeStratz(history(250, sec - 100));
    const r = await fetchStratzHistory(client, OWNER, null);
    expect(pages).toEqual([0, 100, 200]);
    expect(r.summaries).toHaveLength(250);
    expect(r.profile?.name).toBe('Owner');
  });

  it('stops at the first page that reaches stopAt', async () => {
    const all = history(250, sec - 100);
    const { client, pages } = fakeStratz(all);
    await fetchStratzHistory(client, OWNER, all[50].startDateTime);
    expect(pages).toEqual([0]);
  });

  it('reports progress per page', async () => {
    const { client } = fakeStratz(history(150, sec - 100));
    const seen: number[] = [];
    await fetchStratzHistory(client, OWNER, null, (n) => seen.push(n));
    expect(seen).toEqual([100, 150]);
  });
});

describe('syncAccount with a STRATZ client', () => {
  it('first sync stores the lifetime history without calling OpenDota', async () => {
    const db = fresh();
    const { client } = fakeStratz(history(250, sec - 100));
    const st = await syncAccount(OWNER, { client: noOpenDota, stratz: client, db, now: () => NOW });
    expect(st.status).toBe('ok');
    expect(st.profile?.name).toBe('Owner');
    expect(await db.records.count()).toBe(250);
    expect(await db.summaries.count()).toBe(250);
  });

  it('keeps matches older than a year as records only', async () => {
    const db = fresh();
    const { client } = fakeStratz([match(2, sec - 100), match(1, sec - 400 * DAY)]);
    await syncAccount(OWNER, { client: noOpenDota, stratz: client, db, now: () => NOW });
    expect(await db.records.count()).toBe(2);
    expect(await db.summaries.count()).toBe(1);
  });

  it('second sync fetches only the newest page', async () => {
    const db = fresh();
    const old = history(250, sec - 10_000);
    await syncAccount(OWNER, { client: noOpenDota, stratz: fakeStratz(old).client, db, now: () => NOW });
    const second = fakeStratz([match(9100, sec - 50), match(9101, sec - 60), ...old]);
    await syncAccount(OWNER, { client: noOpenDota, stratz: second.client, db, now: () => NOW, force: true });
    expect(second.pages).toEqual([0]);
    expect(await db.records.count()).toBe(252);
  });

  it('marks the token expired and keeps existing matches', async () => {
    const db = fresh();
    await syncAccount(OWNER, { client: noOpenDota, stratz: fakeStratz(history(5, sec - 100)).client, db, now: () => NOW });
    const st = await syncAccount(OWNER, {
      client: noOpenDota,
      stratz: fakeStratz([], { authError: true }).client,
      db,
      now: () => NOW + 1000,
      force: true,
    });
    expect(st.status).toBe('token-expired');
    expect(st.error).toBe(TOKEN_EXPIRED_MESSAGE);
    expect(st.stratzComplete).toBe(true);
    expect(st.lastSyncAt).toBe(NOW);
    expect(st.profile?.name).toBe('Owner');
    expect(await db.records.count()).toBe(5);
  });

  it('reports an account with no STRATZ matches as private', async () => {
    const db = fresh();
    const st = await syncAccount(OWNER, { client: noOpenDota, stratz: fakeStratz([]).client, db, now: () => NOW });
    expect(st.status).toBe('private');
    expect(st.error).toBe(STRATZ_EMPTY_MESSAGE);
  });

  it('fails instead of stopping early when STRATZ returns no match list for a page', async () => {
    const db = fresh();
    const st = await syncAccount(OWNER, {
      client: noOpenDota,
      stratz: fakeStratz(history(250, sec - 100), { nullMatchesAt: 100 }).client,
      db,
      now: () => NOW,
    });
    expect(st.status).toBe('error');
    expect(st.stratzComplete).toBeFalsy();
  });

  it('walks the whole STRATZ history until one full walk has finished', async () => {
    const db = fresh();
    // Earlier matches came from OpenDota: they must not stop the first STRATZ walk.
    await db.records.put({ key: `${OWNER}:1`, accountId: OWNER, matchId: 1, startTime: sec - 50, duration: 1, win: true });
    const first = fakeStratz(history(250, sec - 100));
    const st = await syncAccount(OWNER, { client: noOpenDota, stratz: first.client, db, now: () => NOW });
    expect(first.pages).toEqual([0, 100, 200]);
    expect(st.stratzComplete).toBe(true);
    const second = fakeStratz(history(250, sec - 100));
    await syncAccount(OWNER, { client: noOpenDota, stratz: second.client, db, now: () => NOW, force: true });
    expect(second.pages).toEqual([0]);
  });
});
