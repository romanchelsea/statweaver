# StatWeaver weekly report and share card

Date: 2026-12-19. Status: approved direction; spec for planning.

## Why

StatWeaver has two roles (agreed with the user, 2026-12-19):

- **Website**: the promotion channel. People find it, use it on their phones, and share it. Public accounts only (OpenDota).
- **Browser extension**: the full product on desktop. Public and private accounts (STRATZ tokens), plus notifications.

Two features serve both roles:

1. A **weekly report** that sums up the past week across all accounts, with a few plain-language takeaways (including "should I stop after losing twice?"). In the extension it arrives as a weekly notification.
2. A **share card**: an image of your combined stats that you can post to a group chat or social media. It carries the StatWeaver logo and web address, so every share advertises the site.

Both are computed in the browser from data StatWeaver already stores. No server, no AI, no cost.

## Decided direction (context for later work)

- No backend that stores users' match data. Private accounts stay extension-only; the website shows a hint for them (see Mobile).
- AI chat and AI-written report commentary come later, built on the same statistics as this spec. Extension first, with the user's own Anthropic API key; a hosted version for the website only if usage justifies it. Not part of this spec.

## Goals

- **Weekly page** (nav: Overview · Matches · Activity · Weekly), on the website and in the extension.
- **Weekly notification** in the extension.
- **Share card** from the Weekly page and from Overview, on the website and in the extension, that works on a phone.
- The Weekly page and the share flow work at 375 px wide.

## Non-goals

- Share links that open a hosted page (needs a server).
- Email, web push, or any notification on the website.
- AI text.
- Peers in the report (the Peers page is not built yet; add a "who you played with" section once it is).
- A general mobile pass over Overview / Matches / Activity (separate work; see Mobile).

## Anti-goals

- A card that leaks account IDs or names the user did not choose to show.
- Takeaways that judge on tiny samples ("Your Pudge is terrible" after one game).

## Weekly report

### Which week

- Weeks run Monday 00:00 to Sunday 23:59, local time.
- The page opens on the **last completed week**. Arrows step to earlier weeks; the current week is selectable and labelled "so far".
- It follows the account selection, and ignores the header time range.
- It uses summaries (kept for 365 days), so weeks older than that are not offered.

### Content, top to bottom

1. **Headline**: games, wins–losses, win rate, and the change in win rate and games against the week before ("+6.2 pts, 4 more games"); total playtime; active days.
2. **Per account**: games, win rate, change vs the week before, most-played hero. Accounts with no games that week are listed as "no games".
3. **Heroes**: most played (top 3); best and worst by win rate among heroes with **at least 3 games** that week.
4. **Positions**: games and win rate per position (exact for STRATZ accounts, estimated otherwise, as on Overview).
5. **Streaks**: longest win streak and longest losing streak, across accounts in time order.
6. **After losses**: win rate of games played right after **2 or more losses in a row** on the same day, against all other games.
7. **Best game**: the match with the highest KDA (ties: the longer match), with hero, account and a link that opens it in Matches.
8. **Takeaways**: up to 3 short sentences picked by rules, each needing a minimum sample:

   | Rule | Needs | Example |
   |---|---|---|
   | After-losses win rate is 10+ points below the rest | ≥ 5 games after losses | "After two losses in a row you won 3 of 10. Consider calling it a day after two." |
   | One account is 15+ points better than another this week | ≥ 5 games on each | "Your smurf (61%) did much better than your main (44%)." |
   | A position is 15+ points better than the rest | ≥ 5 games in that position | "Position 4 carried your week: 8–2." |
   | Win rate changed 10+ points from the week before | ≥ 10 games in each week | "Best week in a while: 62%, up 14 points." |
   | Games per active day ≥ 8 | — | "You averaged 9 games a day you played." |

   Thresholds are named constants in one place. *(My call; the values are a starting point to tune.)*

- Empty week: "No games this week" with a link to the previous week that has games.

### Code

- `src/lib/weekly.ts`, pure functions over `MatchSummary[]` / `MatchRecord[]` so tests run without a browser:
  - `weekBounds(date, offsetWeeks): [from, to]` (local Monday to Sunday);
  - `weeklyReport(rows, previousRows, accounts): WeeklyReport`;
  - `streaks(rows)`;
  - `afterLosses(rows, minLosses = 2)`;
  - `takeaways(report): Takeaway[]`.
- `src/app/report/page.tsx` plus components in `src/components/report/`; extension route `#/report`; nav entry in `AppShell`.
- Reuse `summarize`, `positionBreakdown`, `topHeroes` and `perAccount` from `stats.ts`, and the formatting helpers from `components/overview/format.ts`.
- These functions are the ones the later AI chat will call as tools, so keep their inputs and outputs plain data.

## Weekly notification (extension only)

- Permissions added to the manifest: `alarms`, `notifications`.
- `chrome.alarms` fires weekly at **Monday 09:00 local time** (computed when the alarm is set; reset on install, on startup, and when the setting changes).
- On the alarm, the background worker:
  1. reads the last completed week from IndexedDB (Dexie works in the service worker) **without syncing first** *(my call: a sync can outlive the service worker; the report page syncs when it opens)*;
  2. shows a notification: title "Your StatWeaver week", body like "23 games · 13–10 · 56.5% (+4.1)", or "No games last week" (no notification if the user has no accounts);
  3. opens `app.html#/report` when the notification is clicked.
- Opening the report page runs the normal sync, so the numbers update if the notification was based on older data.
- Setting: "Weekly notification" on/off in the popup, **on by default**, stored in `chrome.storage.local`. *(My call.)*

## Share card

### Kinds

- **Weekly card** (from the Weekly page): week dates, headline numbers, top 3 heroes, best position, longest win streak, and the first takeaway.
- **Overview card** (from Overview): the header time range, total games, win rate, KDA, number of accounts, top 3 heroes, position split.

### Look

- 1080 × 1350 px (4:5 portrait, which fits phone screens and social feeds), dark theme regardless of the site theme, StatWeaver colours.
- Footer: logo, "StatWeaver", and the site address (from one constant, currently `manta-rouge.vercel.app`; update when the domain changes).
- Hero portraits from the Steam CDN. If an image cannot be drawn (see Build notes), show the hero name instead.

### Privacy

- Default: no account names, IDs or avatars. The card says "4 accounts".
- A toggle "Show account names" adds the profile names (never the numeric IDs). It is remembered per device.

### Actions (dialog with a live preview)

- **Share**: `navigator.share({ files: [png] })` when `navigator.canShare` accepts files (most phones). This is the main button on mobile.
- **Download PNG**: always available.
- **Copy image**: `navigator.clipboard.write` with a PNG `ClipboardItem` where supported (desktop Chrome/Edge).
- File name: `statweaver-week-2026-12-08.png` / `statweaver-overview.png`.

### Build notes

- Render the card as a React component off-screen at its real size, then turn it into a PNG with `html-to-image` (`toBlob`). *(My call: reuses our components and Tailwind; canvas drawing by hand would duplicate the UI.)*
- `html-to-image` loads images through `fetch` to inline them, so:
  - the website CSP needs `connect-src` for `https://cdn.cloudflare.steamstatic.com` (and `https://avatars.steamstatic.com` when names and avatars are shown);
  - the Steam CDN must send CORS headers. **Check this first.** If it does not, draw hero names instead of portraits, and leave avatars out.
- The logo comes from our own assets, so it always works.

## Mobile

- Weekly page and share dialog: a single column at 375 px, numbers in tiles, no horizontal scrolling.
- The website shows a one-time dismissible hint when an account has no public data: "Private account? Use the StatWeaver extension on a computer, or turn on Expose Public Match Data in Dota 2."
- A full mobile pass over the other pages is recommended before promoting the site. It is separate work, not this spec.

## Testing

- `weekly.ts`:
  - week bounds across a DST change and a year boundary;
  - previous-week deltas;
  - streaks across two accounts interleaved in time;
  - after-losses counting only same-day runs;
  - each takeaway rule firing and not firing at its threshold;
  - an empty week.
- The report page renders the empty state and a full week from fixtures.
- The notification text builder is a pure function with tests. The alarm time calculation (next Monday 09:00 from any date) is tested.
- Share card:
  - the privacy toggle hides and shows names, and never shows IDs;
  - the Share / Download / Copy buttons appear according to the capabilities the browser reports (stubbed `navigator.canShare` and `ClipboardItem`).
- A manual check on a real phone: share to a chat app.

## Left to the builder

- Exact card layout and typography within the 1080 × 1350 frame.
- Icons and wording of empty states.
