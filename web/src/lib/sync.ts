import type { D2Db, SyncState } from '@/lib/db';
import type { OpenDotaClient } from '@/lib/opendota';
import { StratzAuthError, type StratzClient } from '@/lib/stratz';
import { fetchStratzHistory } from '@/lib/sync-stratz';
import { supportsStratz } from '@/platform';
import { RECORD_FIELDS, SUMMARY_FIELDS, toHeroes, toItems, toProfile, toRecord, toSummary } from '@/lib/normalize';
import type { AccountId, HeroInfo, ItemInfo } from '@/lib/types';

export const SYNC_TTL_MS = 6 * 3600 * 1000;
export const SUMMARY_DAYS = 365;
export const DETAIL_DAYS = 90;
export const DAY = 86400;
const CONSTANTS_TTL_MS = 7 * 24 * 3600 * 1000;
export const PRIVATE_MESSAGE = supportsStratz
  ? 'No public match data. Add a STRATZ token for this account in Manage accounts.'
  : 'No public match data. This account may have "Expose Public Match Data" turned off in Dota 2. The StatWeaver browser extension can show it with a STRATZ token.';
export const STRATZ_EMPTY_MESSAGE = 'STRATZ returned no matches for this account.';
export const TOKEN_EXPIRED_MESSAGE = 'STRATZ token expired or revoked. Paste a new one in Manage accounts.';

export type SyncStage = 'profile' | 'records' | 'summaries' | 'done';

export async function syncAccount(
  accountId: AccountId,
  deps: {
    client: OpenDotaClient;
    /** Set when the account has a STRATZ token: its matches then come from STRATZ instead of OpenDota. */
    stratz?: StratzClient;
    db: D2Db;
    now?: () => number;
    force?: boolean;
    onStage?: (s: SyncStage) => void;
  },
): Promise<SyncState> {
  const { client, db, force } = deps;
  const now = (deps.now ?? Date.now)();
  const nowSec = now / 1000;
  const prev = await db.syncState.get(accountId);
  if (!force && prev?.status === 'ok' && now - prev.lastSyncAt < SYNC_TTL_MS) return prev;

  try {
    if (deps.stratz) return await syncFromStratz(accountId, deps.stratz, db, now, prev, deps.onStage);
    deps.onStage?.('profile');
    const profile = toProfile(await client.get<unknown>(`/players/${accountId}`), accountId);
    if (!profile) {
      const st: SyncState = { accountId, lastSyncAt: now, status: 'private', error: PRIVATE_MESSAGE, profile: null };
      await db.syncState.put(st);
      deps.onStage?.('done');
      return st;
    }

    const path = `/players/${accountId}/matches`;
    deps.onStage?.('records');
    const newestRec = await db.records.where('accountId').equals(accountId).reverse().sortBy('startTime').then((r) => r[0]);
    const recParams: Record<string, string | number | string[]> = { significant: 0, project: RECORD_FIELDS };
    if (newestRec) recParams.date = Math.ceil((nowSec - newestRec.startTime) / DAY) + 1;
    const rawRecords = await client.get<Parameters<typeof toRecord>[0][]>(path, recParams);

    deps.onStage?.('summaries');
    const newestSum = await db.summaries.where('accountId').equals(accountId).reverse().sortBy('startTime').then((r) => r[0]);
    const date = newestSum ? Math.min(SUMMARY_DAYS, Math.ceil((nowSec - newestSum.startTime) / DAY) + 1) : SUMMARY_DAYS;
    const rawSummaries = await client.get<Parameters<typeof toSummary>[0][]>(path, {
      significant: 0, project: SUMMARY_FIELDS, date,
    });

    const records = rawRecords.map((m) => toRecord(m, accountId));
    const summaries = rawSummaries.map((m) => toSummary(m, accountId));
    await db.records.bulkPut(records);
    await db.summaries.bulkPut(summaries);
    await db.summaries.where('startTime').below(nowSec - SUMMARY_DAYS * DAY).delete();
    await db.details.where('startTime').below(nowSec - DETAIL_DAYS * DAY).delete();

    const total = await db.records.where('accountId').equals(accountId).count();
    const st: SyncState =
      total === 0
        ? { accountId, lastSyncAt: now, status: 'private', error: PRIVATE_MESSAGE, profile }
        : { accountId, lastSyncAt: now, status: 'ok', profile };
    await db.syncState.put(st);
    deps.onStage?.('done');
    return st;
  } catch (e) {
    if (e instanceof StratzAuthError) {
      const st: SyncState = {
        accountId,
        lastSyncAt: prev?.lastSyncAt ?? 0,
        status: 'token-expired',
        error: TOKEN_EXPIRED_MESSAGE,
        profile: prev?.profile ?? null,
        stratzComplete: prev?.stratzComplete,
      };
      await db.syncState.put(st);
      return st;
    }
    const st: SyncState = {
      accountId,
      lastSyncAt: prev?.lastSyncAt ?? 0,
      status: 'error',
      error: e instanceof Error ? e.message : String(e),
      profile: prev?.profile ?? null,
      stratzComplete: prev?.stratzComplete,
    };
    await db.syncState.put(st);
    return st;
  }
}

async function syncFromStratz(
  accountId: AccountId,
  stratz: StratzClient,
  db: D2Db,
  now: number,
  prev: SyncState | undefined,
  onStage?: (s: SyncStage) => void,
): Promise<SyncState> {
  const nowSec = now / 1000;
  onStage?.('records');
  // Stored matches only bound the walk after a full STRATZ walk: rows from OpenDota or a failed walk may have gaps.
  const newest = prev?.stratzComplete
    ? await db.records.where('accountId').equals(accountId).reverse().sortBy('startTime').then((r) => r[0])
    : undefined;
  const { profile, summaries } = await fetchStratzHistory(stratz, accountId, newest?.startTime ?? null);

  onStage?.('summaries');
  const records = summaries.map(({ key, matchId, startTime, duration, win }) => ({
    key, accountId, matchId, startTime, duration, win,
  }));
  await db.records.bulkPut(records);
  await db.summaries.bulkPut(summaries.filter((s) => s.startTime >= nowSec - SUMMARY_DAYS * DAY));
  await db.summaries.where('startTime').below(nowSec - SUMMARY_DAYS * DAY).delete();
  await db.details.where('startTime').below(nowSec - DETAIL_DAYS * DAY).delete();

  const total = await db.records.where('accountId').equals(accountId).count();
  const st: SyncState = {
    accountId,
    lastSyncAt: now,
    status: total === 0 ? 'private' : 'ok',
    ...(total === 0 ? { error: STRATZ_EMPTY_MESSAGE } : {}),
    profile: profile ?? prev?.profile ?? null,
    stratzComplete: true,
  };
  await db.syncState.put(st);
  onStage?.('done');
  return st;
}

export async function removeAccountData(db: D2Db, accountId: AccountId): Promise<void> {
  await db.transaction('rw', db.records, db.summaries, db.syncState, async () => {
    await db.records.where('accountId').equals(accountId).delete();
    await db.summaries.where('accountId').equals(accountId).delete();
    await db.syncState.delete(accountId);
  });
}

export async function loadConstants(deps: {
  client: OpenDotaClient;
  db: D2Db;
  now?: () => number;
}): Promise<{ heroes: Record<number, HeroInfo>; items: Record<number, ItemInfo> }> {
  const { client, db } = deps;
  const now = (deps.now ?? Date.now)();
  async function load<T>(key: 'heroes' | 'items', fetcher: () => Promise<T>): Promise<T> {
    const row = await db.constants.get(key);
    if (row && now - row.fetchedAt < CONSTANTS_TTL_MS) return row.data as T;
    const data = await fetcher();
    await db.constants.put({ key, data, fetchedAt: now });
    return data;
  }
  const heroes = await load('heroes', async () => toHeroes(await client.get<unknown[]>('/heroes') as never[]));
  const items = await load('items', async () => toItems(await client.get<Record<string, unknown>>('/constants/items')));
  return { heroes, items };
}
