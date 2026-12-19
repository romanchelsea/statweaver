# Changelog

Feature updates by date, newest first.

## 2026-12-19

### Added
- **Browser extension** (Chrome, Edge, Brave) built from the same code as the website, with the full Overview / Matches / Activity UI.
- **Private accounts via STRATZ** (extension): an optional STRATZ token per account in **Manage accounts**. The token is checked before saving, and each account shows whether its token is connected, expired or missing. Tokens are kept in the extension's local storage only.
- STRATZ sync for accounts with a token: full history on the first sync, then only new matches; exact positions; private players shown by name in match details.
- Toolbar popup with each account's latest result and sync status, and a button to open the full page.
- New name and look: **StatWeaver**, with a new logo and favicon.
- English and Chinese READMEs, and this changelog.
- Design for the upcoming **Peers** page: most-met teammates and opponents, and how strong each one is.
- Design for the upcoming **weekly report** (with a weekly notification in the extension) and **share card** image.

### Changed
- The OpenDota API key field now says it raises rate limits and does not unlock private accounts.
- Accounts with no public data now point to the extension instead of "coming later".

### Fixed
- A STRATZ sync that is cut short no longer leaves gaps that later syncs never fill.
- Checking a token now warns when it cannot see any of the account's matches (for example, a token from a different account).
- Match details cached from OpenDota, with the private player anonymous, are fetched again from STRATZ once the account has a token.

### Removed
- The original single-file panel (`index.html`) and its local STRATZ proxy tools.

## 2026-10-29

### Changed
- Rebranded as Manta, with a modern violet UI and a light / dark / system theme switch.

## 2026-10-23

### Added
- **Website** (Next.js), using the public OpenDota API:
  - add accounts by Steam64 ID, Steam32 ID or profile link, and choose which accounts count toward the stats;
  - **Overview**: combined KPIs, per-account comparison, positions, solo vs party, top heroes, recent matches;
  - **Matches**: one list across accounts, with match details (teams, items, gold/XP graphs);
  - **Activity**: lifetime calendar heatmap, weekday × hour heatmap, win rate by Nth game of the day;
  - one time range filter (7 days to 1 year, or custom) for every page.
- Data stored only in the browser (IndexedDB), with incremental sync and OpenDota rate-limit handling.
- Content-Security-Policy and other security headers; Vercel deployment guide.
- MIT license.

### Fixed
- Data for an account removed during a running sync is no longer written back.
