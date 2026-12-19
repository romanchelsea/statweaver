# StatWeaver

English | [简体中文](README.zh-CN.md)

**Every Dota 2 account you own, in one view.** StatWeaver merges the match history of all your Dota 2 accounts (main, smurfs, old accounts) into one set of stats, one match list and one activity history.

It ships in two forms built from the same code:

| | Website | Browser extension |
|---|---|---|
| Runs on | Any browser (hosted on Vercel) | Chrome, Edge, Brave |
| Public accounts | Yes, via [OpenDota](https://www.opendota.com) | Yes, via OpenDota |
| Private accounts | No | Yes, via [STRATZ](https://stratz.com) with a per-account token |
| Where your data lives | Your browser only | The extension only |

## Features

- **Accounts**: add accounts by Steam64 ID, Steam32 ID or profile link; pick which ones count toward the stats; one time range (7 days to 1 year, or custom) applies everywhere.
- **Overview**: combined KPIs, per-account comparison, position split, solo vs party, most-played heroes, recent matches.
- **Matches**: one list across all accounts; open a match for both teams, items and the gold/XP advantage graphs.
- **Activity**: lifetime calendar heatmap, weekday × hour heatmap, and win rate by the Nth game of the day.
- **Private accounts (extension)**: paste a STRATZ API token generated while logged into STRATZ as that account. StatWeaver checks the token, syncs the account's full history from STRATZ, shows exact positions, and shows private players by name in match details. Tokens stay in the extension's local storage and are only ever sent to `api.stratz.com`.
- **Toolbar popup (extension)**: each account's latest result and sync status at a glance.
- **Light and dark theme**, local caching with incremental sync (data refreshes at most every 6 hours, or when you press Refresh).

Planned next: a **Peers** page that ranks the teammates and opponents you meet most and how strong they are (design: [docs/superpowers/specs/2026-12-19-peers-design.md](docs/superpowers/specs/2026-12-19-peers-design.md)).

See [CHANGELOG.md](CHANGELOG.md) for what changed and when.

## Project structure

```
.
├── web/                        # the app: website and browser extension
│   ├── src/
│   │   ├── app/                # Next.js pages: Overview (/), Matches, Activity; favicon
│   │   ├── components/         # UI: app shell, account dialog, STRATZ token field, popup,
│   │   │                       #     overview / matches / activity panels, charts, ui primitives
│   │   ├── hooks/              # React hooks: sync, data queries, match details
│   │   ├── lib/                # data layer: OpenDota and STRATZ clients, normalizers,
│   │   │                       #     IndexedDB (Dexie) storage, sync, stats, settings
│   │   ├── platform/           # host layer: next.tsx (website) / extension.tsx (extension)
│   │   └── assets/             # logo and icon
│   ├── extension/
│   │   ├── entrypoints/        # extension pages: app (full UI), popup, background
│   │   ├── lib/                # STRATZ User-Agent rule
│   │   └── public/icon/        # toolbar icons
│   ├── wxt.config.ts           # extension build (WXT) and manifest
│   └── next.config.ts          # website build
├── docs/superpowers/           # design docs (specs/) and implementation plans (plans/)
├── CHANGELOG.md
└── LICENSE
```

Shared code imports host-specific pieces (links, routing, lazy loading, token storage) from `@/platform`. It resolves to `src/platform/next.tsx` for the website and tests, and to `src/platform/extension.tsx` in the extension build, so both use the same components and data layer.

## Getting started

```bash
cd web
npm install
npm run dev         # website at http://localhost:3000
npm test            # unit tests (Vitest)
npm run build:ext   # extension in web/.output/chrome-mv3
```

To load the extension: open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose `web/.output/chrome-mv3`.

More detail (security headers, packaging the extension, deploying to Vercel): [web/README.md](web/README.md).

## License

[MIT](LICENSE)
