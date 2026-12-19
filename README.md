# StatWeaver

English | [简体中文](README.zh-CN.md)

Every Dota 2 account you own, in one view.

StatWeaver combines the match statistics of several Dota 2 accounts in one place. It comes in two forms built from the same code in [`web/`](web/):

- **Website** (Next.js, hosted on Vercel): uses the public [OpenDota](https://www.opendota.com) API, so it shows accounts with public match data. Your account list and match cache stay in your browser.
- **Browser extension** (Chrome, Edge, Brave): the same UI, plus private accounts. Paste a [STRATZ](https://stratz.com) API token for an account (generated while logged into STRATZ as that account) and the extension reads that account's matches from STRATZ. Tokens stay in the extension's local storage.

Pages:
- **Overview**: combined and per-account stats, positions, solo vs party, most-played heroes
- **Matches**: one match list across all accounts, with match details (both teams, items, gold/XP graphs)
- **Activity**: calendar heatmap, weekday × hour heatmap, win rate by Nth game of the day

Development, tests, building the extension and deploying to Vercel: see [web/README.md](web/README.md).

## License

[MIT](LICENSE)
