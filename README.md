# dota2-multi-account-panel

English | [简体中文](README.zh-CN.md)

A single-file web page that combines the stats of several Dota 2 accounts in one view (data from the public OpenDota API).

Usage: open `index.html` in a browser, click **Accounts / Settings**, and enter one account ID per line (Steam64, Steam32 or a profile link).

Features:
- Account selection: click an account card to include or exclude it from the stats
- Filters: time range, hero, position, game mode, lobby type, solo/party, win/loss (multi-select)
- Overview: combined KPIs, per-account comparison, position split, solo vs party, most-played heroes
- Heroes: combined hero stats (sortable, with the split per account); click a hero to see its matches
- Peers: teammates and opponents merged across all accounts, plus how your own accounts played with and against each other
- Activity: one-year calendar heatmap, weekday × hour heatmap, win rate by Nth game of the day
- Trends: win rate, KDA, GPM and more by day/week/month, games per period, rolling 20-game win rate
- Matches: one list of all accounts' matches; click a match for details (both teams, items, gold/XP graphs)

## Private accounts (STRATZ)

Accounts with "Expose Public Match Data" turned off show no data on OpenDota. A STRATZ API token generated while logged into stratz.com as that account can read the account's own matches (verified).

1. Copy `tools/stratz-tokens.example.json` to `tools/stratz-tokens.json` and fill it in as `"account ID": "token"` (generate each token while logged into STRATZ as that account).
2. Start the local proxy: `node tools/stratz-proxy.mjs` (Node 18+).
3. Open http://127.0.0.1:8787 in the browser. Do not open the `index.html` file directly, or STRATZ will not be used.

Accounts with a token show a "Stratz" badge, and:
- their matches come from STRATZ (the first load fetches the whole history, later loads only new matches);
- positions are exact;
- peers are counted from each match's player list, so every filter applies;
- match details come from STRATZ, so private players are not shown as anonymous.

Tokens stay on this machine in `tools/stratz-tokens.json` (listed in `.gitignore`). The proxy only listens on 127.0.0.1, and the page never sees the tokens. `tools/stratz-probe.mjs` tests a token on its own.

Notes:
- Match lists are cached in the browser's IndexedDB and not requested again for 6 hours; **Refresh** fetches only new matches.
- For accounts without STRATZ, positions are estimated from lane and last hits. Only matches parsed by OpenDota have lane data; the rest show as "Unknown".
- For accounts without STRATZ, peers come from OpenDota's server-side totals, so position, party, multi-select hero/mode and similar filters cannot apply to them; the page says so.
- The free API allows about 60 requests per minute; you can enter an OpenDota API key in Settings.

## Web app

The `web/` folder is the Next.js version of the multi-account panel, named **StatWeaver** (OpenDota data, stored only in your browser). It also builds as a Chrome/Edge browser extension that can show private accounts with per-account STRATZ tokens. See [web/README.md](web/README.md) for development, testing, the extension and Vercel deployment.
