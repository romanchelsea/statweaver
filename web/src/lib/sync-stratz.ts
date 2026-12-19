import { Q_MATCHES, stratzProfile, stratzSummary, type StratzMatchesPage } from '@/lib/normalize-stratz';
import { StratzError, type StratzClient } from '@/lib/stratz';
import type { AccountId, AccountProfile, MatchSummary } from '@/lib/types';

export const STRATZ_PAGE = 100;

/**
 * Pages through an account's STRATZ history, newest first. Stops at a short page, or at the
 * first page that reaches `stopAt` (the newest match already stored), so later syncs are cheap.
 */
export async function fetchStratzHistory(
  client: StratzClient,
  accountId: AccountId,
  stopAt: number | null,
  onPage?: (count: number) => void,
): Promise<{ profile: AccountProfile | null; summaries: MatchSummary[] }> {
  const id = Number(accountId);
  const summaries: MatchSummary[] = [];
  let profile: AccountProfile | null = null;
  for (let skip = 0; ; skip += STRATZ_PAGE) {
    const d = await client.query<StratzMatchesPage>(Q_MATCHES, { id, take: STRATZ_PAGE, skip });
    if (skip === 0) profile = stratzProfile(d.player?.steamAccount ?? null, accountId);
    // A missing list (STRATZ returned an error for it) must not look like the end of the history.
    if (!d.player?.matches) throw new StratzError(200, 'STRATZ did not return the match list. Try again later.');
    const page = d.player.matches;
    for (const m of page) {
      const s = stratzSummary(m, accountId);
      if (s) summaries.push(s);
    }
    onPage?.(summaries.length);
    if (page.length < STRATZ_PAGE || (stopAt != null && page.some((m) => m.startDateTime <= stopAt))) break;
  }
  return { profile, summaries };
}
