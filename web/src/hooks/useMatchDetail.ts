'use client';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { db } from '@/lib/db';
import { toDetail } from '@/lib/normalize';
import { Q_MATCH, stratzDetail, type StratzMatchFull } from '@/lib/normalize-stratz';
import { createOpenDotaClient } from '@/lib/opendota';
import { useSettings } from '@/lib/settings';
import { createStratzClient } from '@/lib/stratz';
import { DAY, DETAIL_DAYS } from '@/lib/sync';
import type { AccountId, MatchDetail } from '@/lib/types';
import { useTokens } from '@/platform';

/**
 * Match details for the row's account. If that account has a STRATZ token the details come from
 * STRATZ, so a private account is not shown as anonymous.
 */
export function useMatchDetail(
  matchId: number | null,
  accountId?: AccountId,
): { data?: MatchDetail; isLoading: boolean; error: Error | null } {
  const { settings } = useSettings();
  const tokens = useTokens();
  const token = accountId ? tokens?.[accountId] : undefined;
  const client = useMemo(() => createOpenDotaClient({ apiKey: settings.apiKey || undefined }), [settings.apiKey]);
  const q = useQuery({
    queryKey: ['match', matchId, !!token],
    // Wait for the token list so a tokened account is not fetched from OpenDota first.
    enabled: matchId != null && tokens !== undefined,
    retry: false,
    staleTime: Infinity,
    queryFn: async (): Promise<MatchDetail> => {
      const id = matchId as number;
      const cached = await db.details.get(id);
      // An OpenDota copy shows a private account as anonymous, so a tokened account refetches from STRATZ.
      if (cached && (!token || cached.source === 'stratz')) {
        const { fetchedAt: _f, source: _s, ...detail } = cached;
        void _f;
        void _s;
        return detail;
      }
      const detail = token
        ? stratzDetail((await createStratzClient({ token }).query<{ match: StratzMatchFull }>(Q_MATCH, { id })).match)
        : toDetail(await client.get<unknown>(`/matches/${id}`));
      if (detail.players.length > 0 && detail.startTime >= Date.now() / 1000 - DETAIL_DAYS * DAY) {
        await db.details.put({ ...detail, fetchedAt: Date.now(), source: token ? 'stratz' : 'opendota' });
      }
      return detail;
    },
  });
  return { data: q.data, isLoading: q.isLoading, error: q.error };
}
