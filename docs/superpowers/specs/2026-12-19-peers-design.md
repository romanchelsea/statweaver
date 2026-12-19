# StatWeaver Peers page: teammates and opponents across accounts

Date: 2026-12-19. Status: draft for approval. Not to be implemented yet (user, 2026-12-19).

## Why

The user plays on several accounts and wants to know, across all of them:

1. which players they meet most often, as teammates and as opponents;
2. which of those players are strong ("靠谱") and which are weak ("坑").

The user's own definition of the signal: a loss together, or a win against them, says the player is weak; a win together, or a loss against them, says the player is strong. Both cases reduce to one number: **that player's win rate in the matches they shared with you**.

## Goals

- A new **Peers** page (nav: Overview · Matches · Activity · Peers) in both the website and the browser extension, listing every player the selected accounts met, merged across accounts.
- Per player: games together and against, your win rate in each, the player's strength score, last time you met, and which of your accounts met them.
- Follows the existing account selection and time range (see the OpenDota limit below).
- In the extension, sync stores all 10 players of every STRATZ match, so a later version can add the player's own performance (KDA, GPM, heroes) without re-syncing. That later version is "approach B" from the conversation; not built now.

## Non-goals (v1)

- The player's own performance in shared matches (approach B). Only stored, not shown.
- Fetching match details per match for OpenDota accounts.
- A table of your own accounts against each other (the old single-file panel had one).
- Notes or tags on players.

## Anti-goals

- Calling someone weak on a tiny sample: a 2–0 stranger must not top the list.
- Double requests or slow page loads that hit OpenDota's per-IP limit (~60/min) for users with many accounts.

## Approach (decided)

Per account, by data source, merged into one table:

- **Accounts synced from OpenDota** (all accounts on the website; accounts without a STRATZ token in the extension): one call per account to `GET /players/{id}/peers`, which OpenDota aggregates server side. Fields used: `account_id`, `personaname`, `avatarfull`, `last_played`, `with_games`, `with_win`, `against_games`, `against_win`, `with_gpm_sum`.
- **Accounts with a STRATZ token** (extension only): computed locally from the stored 10-player lists. Exact, and follows any time range.
- An account with a token uses only STRATZ, never both, so its matches are not counted twice.

Considered and rejected:
- Fetching match details for every OpenDota match to get 10-player lists: thousands of requests, far past OpenDota's rate limit.
- STRATZ-only: the website and accounts without tokens would have no Peers page.

## Metrics

For one player P, summed over the selected accounts:

| Column | Formula |
|---|---|
| Together | `with_games + against_games` |
| With: games, your win rate | `with_games`, `with_win / with_games` |
| Against: games, your win rate | `against_games`, `against_win / against_games` (`against_win` = your wins) |
| **Strength** (P's win rate with you, smoothed) | `(with_win + (against_games − against_win) + 5) / (Together + 10)` |
| Avg GPM together | `with_gpm_sum / with_games` (OpenDota rows only; STRATZ rows add the player's GPM in with-games) |
| Last met | max `last_played` / start time |

Strength starts every player at 5 wins and 5 losses (50%), so small samples stay near 50%: 2–0 shows 58%, 15–5 shows 67%. *(My call; the constant 5 is a named constant so it can be tuned.)* A tooltip on the column explains it in one line: "This player's win rate in matches with you (teammate or opponent), pulled toward 50% when there are few games."

## Page

```
Peers                                           Min. games together [ 3 ]
┌───────────────────┬──────────┬─────────┬──────────────┬──────────────┬─────────┬──────────┬─────────────┐
│ Player            │ Together │Strength │ With  (win%) │ Against(win%)│ GPM w/  │ Last met │ My accounts │
├───────────────────┼──────────┼─────────┼──────────────┼──────────────┼─────────┼──────────┼─────────────┤
│ (◯) Alice  Yours  │    48    │  61.2%  │ 30   63.3%   │ 18   44.4%   │   512   │ 2d ago   │ ●12 ●36     │
│ (◯) Bob           │    21    │  38.1%  │ 15   33.3%   │  6   66.7%   │   389   │ Today    │ ●21         │
└───────────────────┴──────────┴─────────┴──────────────┴──────────────┴─────────┴──────────┴─────────────┘
 links per row: OpenDota · STRATZ profile
```

- Default sort: Together, descending. Every numeric column sorts on click.
- Min. games together: default 3, persisted with the other settings. *(My call: below 3, win rates mean nothing.)*
- Strength is coloured green above 55%, red below 45%, neutral otherwise. *(My call.)*
- At most 300 rows after filtering.
- Your own accounts appear with a "Yours" tag (games where two of your accounts met).
- "My accounts": one coloured dot per account (existing `accountColor`), with the number of shared games.
- Notes above the table when they apply:
  - custom time range with OpenDota accounts: "OpenDota peers can only be filtered by days before today, so for <accounts> this covers <from> to today."
  - accounts whose peers failed to load, by name, with the error.
  - private accounts without data: "No peers for <account>: its matches are private. Add a STRATZ token in the extension."
- Loading: the table renders as soon as the first source returns; a small spinner shows sources still loading.

## Data

### OpenDota peers

- New `fetchOpenDotaPeers(client, accountId, days)` → normalized `PeerRow[]` (`{ peerId, name, avatar, lastPlayed, withGames, withWin, againstGames, againstWin, withGpmSum, source: accountId }`).
- Field meaning to confirm against a real response before relying on it: `with_win` = wins together, `against_win` = the queried account's wins against P. Keep a captured, anonymized response as the test fixture.
- Query params: `significant=0` (same as the existing summaries call) and `date=<days>`:
  - preset range → its days;
  - custom range → days from its start to today (the end date cannot be applied; see the note above).
- Cached with TanStack Query per `(accountId, days)`, `staleTime` = `SYNC_TTL_MS` (6 h); the header **Refresh** button also invalidates it. Not persisted to IndexedDB. *(My call: one request per account per page visit is cheap, and peers change after every match.)*
- Requests go through the existing `createOpenDotaClient` limiter (3 concurrent, 429 retry).

### STRATZ 10-player lists (extension)

- New Dexie table `matchPlayers` (database version 2): key `${accountId}:${matchId}`, indexes `accountId`, `startTime`, `[accountId+startTime]`. Row:
  `{ key, accountId, matchId, startTime, win, isRadiant, players: StoredPlayer[] }`
  where `StoredPlayer = { accountId: number | null, name: string | null, isRadiant, heroId, position, kills, deaths, assists, gpm, xpm, lastHits, heroDamage, towerDamage, partyId }` for all 10 players (anonymous players have `accountId: null`).
- `Q_MATCHES` already requests these fields; `fetchStratzHistory` returns the stored rows alongside the summaries, and `syncFromStratz` writes them in the same pass.
- Retention: same window as summaries (`SUMMARY_DAYS` = 365), pruned in the same place. *(Peers never look further back: `timeBounds` caps ranges at 365 days. About 1 KB per match.)*
- `removeAccountData` also deletes the account's `matchPlayers`.
- **Backfill:** accounts synced before this change have no lists. The version 2 upgrade sets `stratzComplete = false` on every `syncState` row, so the next sync walks the full STRATZ history once and fills them.
- Local peers: `stratzPeers(rows, accountId)` → `PeerRow[]` with the same shape as OpenDota's, skipping anonymous players and the account itself; GPM sum from the peer's `gpm` in with-games.

### Merge

`mergePeers(rows: PeerRow[], ownAccounts)` → one entry per `peerId`, summing counts, taking the latest name/avatar (OpenDota avatar preferred; STRATZ rows have no avatar) and max last-played, keeping per-source game counts for the dots.

Counting is **per account**: if two of your selected accounts were in the same match with P, P's counts go up by two. OpenDota's server-side numbers cannot be de-duplicated, so STRATZ rows count the same way for consistency. *(My call; this only happens when your own accounts share a match.)*

## Code layout

- `src/lib/peers.ts`: `PeerRow`, `fetchOpenDotaPeers`, `stratzPeers`, `mergePeers`, `strength`, `peersDays(range, now)`.
- `src/hooks/usePeers.ts`: picks the source per selected account (token → STRATZ local, otherwise OpenDota), runs the queries, merges, reports loading/errors/notes.
- `src/components/peers/PeerTable.tsx`, `src/app/peers/page.tsx`; extension route `#/peers` in `extension/entrypoints/app/main.tsx`; nav entry in `AppShell`.
- `src/lib/settings.ts`: `peerMinGames` (default 3).
- Website CSP already allows `api.opendota.com` and the Steam avatar host.

## Testing

- `peers.ts`: normalization of an OpenDota `/peers` fixture; `stratzPeers` with/against/anonymous/self; `mergePeers` sums and dot counts; `strength` values (2–0 → 58.3%, 15–5 → 66.7%, 0 games → 50%); `peersDays` for presets and a custom range.
- Sync: `matchPlayers` written in the same pass as summaries, pruned at 365 days, removed with the account; version 2 upgrade clears `stratzComplete`.
- `usePeers`: tokened account never calls OpenDota `/peers`; untokened account does; one failing account still shows the others with an error note.
- `PeerTable`: default sort, min-games filter, "Yours" tag, custom-range note.

## Left to the builder

- Exact column widths and mobile layout (the table scrolls horizontally on narrow screens, like Matches).
- Wording of empty states.
