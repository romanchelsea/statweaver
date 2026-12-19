# Manta browser extension: private accounts via STRATZ

Date: 2026-12-19. Status: draft for approval.

## Why

Accounts with "Expose Public Match Data" turned off are invisible on OpenDota. The owner of such an account can still read its matches from STRATZ with an API token generated while logged into STRATZ as that account (verified by the user, 2026-10-23). The browser cannot call STRATZ directly: STRATZ requires `User-Agent: STRATZ_API`, which page JavaScript cannot set, and it does not allow cross-site requests.

The earlier phase 2 plan relayed STRATZ through a Manta server route (`2026-10-23-hosted-multi-account-web-app-design.md`). The user prefers a browser extension instead:

- tokens never leave the user's machine, so the player does not have to trust a Manta server with them;
- requests go out from the player's own browser and IP, so there is no shared datacenter IP for STRATZ/Cloudflare to block, and no server cost.

Like the Monica AI extension, the extension is a full product surface, not just a helper: it manages accounts and tokens and has its own page showing the combined matches.

## Goals

- A Chromium extension (Chrome, Edge, Brave) that shows the same Overview, Matches and Activity views as the website, across all of the user's accounts, including private ones.
- Per-account STRATZ token management inside the extension: add, replace, remove, see status (connected / expired / none).
- One codebase for both products (approach A below). The website keeps working as today for public accounts.

## Non-goals (v1)

- Firefox and Safari. Firefox needs its own manifest tweaks and store review; Safari needs an Xcode wrapper. Later.
- Mobile.
- Syncing accounts or data between the website and the extension. They are separate origins with separate storage. (Possible later: JSON export/import of the account list.)
- The server relay from the phase 2 plan. Not built.
- Changing the website's behavior. The website may later link to the extension ("See private accounts"), nothing more.

## Anti-goals

- A STRATZ token reaching any page script, any server, any log, or the website.
- The extension acting as a general STRATZ proxy for web pages (no messaging API that lets a site run arbitrary queries with the user's token).
- Broad permissions. No `<all_urls>`, no content scripts on arbitrary sites, no `tabs` history access.

## Approaches considered

- **A. Second build target inside the existing `web/` package (chosen).** Add `web/extension/` built with WXT (Vite-based extension framework). The few Next.js imports move behind a small `@/platform` layer with a Next implementation and an extension implementation. Smallest change; existing tests and history untouched; one `package.json` holds both sets of build deps.
- **B. Monorepo (`packages/core`, `apps/web`, `apps/extension`).** Cleaner boundaries, but a large file move before any user-visible progress. Deferred: easy to do later if a third target appears.
- **Rejected: Next.js static export loaded in the extension.** Next's exported pages rely on inline scripts that MV3's extension CSP forbids, and file-based routing breaks under `chrome-extension://`.
- **Rejected: iframe the website inside the extension.** Tokens would have to cross into the website origin, which defeats the point.

## Design

### Extension surfaces

- **Main page** (`chrome-extension://<id>/app.html`, opened in a tab from the popup or the toolbar): the full Manta UI, `AppShell` with Overview / Matches / Activity, routed with a hash router (`#/`, `#/matches`, `#/activity`).
- **Popup** (toolbar click): small list of accounts with avatar, last match result and time, sync state; buttons "Open Manta" and "Refresh". *(My call: charts need width, so the popup does not try to show them.)*
- **Background service worker**: installs the header rule (below) on install/update. No long-running work in v1; syncing runs in the page that is open, as on the website.

### How STRATZ requests work

Extension pages run on the extension origin. With `host_permissions: ["https://api.stratz.com/*"]`, `fetch` from an extension page is not subject to CORS. But Chromium still drops a `User-Agent` set on `fetch`, even in extensions. So:

- A static `declarativeNetRequest` rule sets `User-Agent: STRATZ_API` on requests to `api.stratz.com/graphql` whose initiator is the extension itself (`initiatorDomains: [<extension id>]`, or the equivalent `tabIds: [-1]`/resource-type condition if the initiator form does not match extension origins). Requests from ordinary websites to STRATZ are not touched.
- **This is the first thing to verify (spike, step 1 of the plan).** If DNR cannot set `User-Agent` for extension-initiated requests, the design falls back to sending the request from the service worker and the plan comes back for discussion.

Calls are made by `src/lib/stratz.ts` (`createStratzClient({ token })`), modeled on `opendota.ts`: GraphQL POST, `Authorization: Bearer <token>`, pacing about 4 requests/second per token, retry with backoff on 429, `401/403` reported as `StratzAuthError`.

### Tokens

- Stored in `chrome.storage.local` under `stratz.tokens` as `{ [accountId]: token }`. Never written to IndexedDB, `localStorage`, logs or error messages.
- Entered in `AccountsDialog`, one optional "STRATZ token" field per account row, shown only in the extension build (`platform.supportsStratz`). On save, the extension makes one small query for that account to check the token; on failure it shows the error and does not save.
- Shown with a status: connected / expired (last call returned 401/403) / none. Remove button per account. Removing an account removes its token.
- Help text: how to get a token (log into stratz.com as that account in another browser profile or private window, open stratz.com/api, copy the token), what it can do (read your STRATZ data), how to revoke it on STRATZ.

### Data and sync

- Settings (account list, selection, time range, OpenDota key) stay in `localStorage` via `src/lib/settings.ts`; the page and popup share the extension origin, so both see them. *(My call: no need to move non-secret settings to `chrome.storage`.)*
- The extension uses the same Dexie database schema (`src/lib/db.ts`) and the same derived stats, in the extension origin's IndexedDB.
- `syncAccount` picks the source per account: **STRATZ if the account has a token, otherwise OpenDota** (my call; keeps public accounts working with no token, same as the website). The website build never has tokens, so it always uses OpenDota.
- STRATZ responses are converted to the existing `MatchRecord`, `MatchSummary`, `AccountProfile` and `MatchDetail` shapes by new functions in `src/lib/normalize-stratz.ts`. The old single-file panel (`index.html`: `Q_MATCHES`, `Q_MATCH`, `stratzToRaw`, `stratzDetail`) is the reference for queries and field mapping. STRATZ gives exact positions, so `position` comes from STRATZ rather than the lane estimate.
- Lifetime records: STRATZ has no cheap "project only these fields" call, so the first sync pages through the full history (the existing stage progress in `AccountBar` shows it); later syncs fetch only pages newer than the newest stored match.
- Match detail for any match containing a tokened account comes from STRATZ, so that account is not shown as anonymous.
- `SyncState.status` gains `'token-expired'` so the account bar and dialog can show it.
- The `PRIVATE_MESSAGE` on the website and in the extension (for accounts without a token) points to the extension instead of "coming in a later version".

### The `@/platform` layer

Shared code imports from `@/platform` instead of `next/*`:

| Export | Website (Next) | Extension |
|---|---|---|
| `Link`, `usePathname` | `next/link`, `next/navigation` | hash-router equivalents |
| `lazy(importFn)` for `EChart` | `next/dynamic` with `ssr: false` | `React.lazy` + `Suspense` |
| `supportsStratz` | `false` | `true` |
| token store (`getTokens`, `setToken`, `removeToken`, `useTokens`) | empty no-op | `chrome.storage.local` |

The two implementations are chosen by a path alias: `@/platform` resolves to `src/platform/next.ts(x)` in the Next/vitest config and to `src/platform/extension.ts(x)` in the WXT config. `layout.tsx`, `proxy.ts` and Next fonts stay website-only. The extension's `app.html` loads `globals.css`, runs the theme script as a file (MV3 forbids inline scripts) and mounts `Providers` + `AppShell`.

### Extension security

- Manifest V3. Permissions: `storage`, `declarativeNetRequest`. Host permissions: `https://api.stratz.com/*`, `https://api.opendota.com/*`. Images from the Steam CDN load as `img` and need no host permission.
- Extension page CSP: `script-src 'self'; object-src 'none'`, connect only to STRATZ and OpenDota.
- No `externally_connectable`: no website, including Manta's, can message the extension in v1.

### Build and release

- `web/extension/` with WXT config; `npm run build:ext` produces `web/.output/chrome-mv3/` and a zip for the Chrome Web Store / Edge Add-ons.
- Before publishing: ask STRATZ (Discord) whether a public extension where each user enters their own token is fine and which token type they expect; add "Powered by STRATZ" in the UI. Publishing waits for that answer; building and local use do not.

## Testing

- Unit tests (vitest, existing setup) for `stratz.ts` (pacing, 429 retry, auth errors), `normalize-stratz.ts` (fixtures captured from real responses with ids anonymized), source selection in `syncAccount`, and the platform token store against a fake `chrome.storage`.
- Existing website tests keep running against the Next platform implementation.
- Manual check in Chrome with an unpacked build: one public account, one private account with token, one private account without token, one expired token.

## Open for the builder

- Exact DNR condition that matches extension-initiated requests (spike decides).
- STRATZ page size and query field list, starting from `index.html`.
- Popup layout details.
- Extension icons: derived from `src/app/icon.svg` (16/32/48/128 px). Name "Manta".
