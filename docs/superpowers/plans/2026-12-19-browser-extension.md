# Manta Browser Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Chromium MV3 extension that shows Manta's Overview / Matches / Activity views across all of the user's accounts, reading private accounts from STRATZ with per-account tokens kept in the extension.

**Architecture:** A second build target inside `web/`, built with WXT. Shared code stops importing `next/*` directly and goes through `@/platform`, which resolves to a Next implementation for the website/vitest and an extension implementation for WXT. A new STRATZ client + normalizer feed the existing Dexie tables; `syncAccount` uses STRATZ for accounts that have a token and OpenDota otherwise. A `declarativeNetRequest` dynamic rule adds `User-Agent: STRATZ_API` to STRATZ requests made by the extension.

**Tech Stack:** TypeScript, React 19, WXT (Vite), Tailwind v4 (`@tailwindcss/vite`), Dexie, TanStack Query, vitest + Testing Library + fake-indexeddb.

**Spec:** `docs/superpowers/specs/2026-12-19-browser-extension-design.md`

## Global Constraints

- All commands run in `web/`. `npm test`, `npm run lint` and `npm run build` (the website) must still pass after every task.
- A STRATZ token is never written to IndexedDB, `localStorage`, `console`, an `Error` message, or `SyncState.error`. It lives only in `chrome.storage.local` under the key `stratz.tokens` as `{ [accountId: string]: string }`.
- Manifest V3. Permissions: exactly `storage`, `declarativeNetRequest`. Host permissions: exactly `https://api.stratz.com/*`, `https://api.opendota.com/*`. No `externally_connectable`, no content scripts.
- Extension page CSP: `script-src 'self'; object-src 'none'`. No inline scripts in extension HTML.
- STRATZ: endpoint `https://api.stratz.com/graphql`, header `Authorization: Bearer <token>`, pacing at most one request per 250 ms per token, retry 429 up to 4 times with 2000 ms × attempt backoff, page size 100.
- Source per account: STRATZ if a token exists for it, otherwise OpenDota. The website build never has tokens.
- Chromium only. Name "Manta". UI shows "Powered by STRATZ" linking to `https://stratz.com` wherever STRATZ data or the token field appears.

## Review Focus

1. **Token for account A pasted on account B** (or a token from a different account): STRATZ still answers, but B's private matches come back empty. Expected: `verifyToken` checks the returned player has matches visible or the user is warned "This token may not belong to this account" (Task 7 test).
2. **Token revoked/expired mid-sync:** expected status `token-expired` for that account only, existing matches stay visible, other accounts keep syncing (Task 5 test).
3. **STRATZ GraphQL partial errors** (`200` with both `data` and `errors`): expected the data is used and no token text appears in the error (Task 3 test).
4. **Incremental sync stops at stored history:** a second sync must not page the whole history again (Task 5 test asserting the number of page requests).
5. **Account removed while its STRATZ paging is in flight:** expected no rows written back and the token removed (Task 5 test, mirroring the existing `removeAccountData` guard in `useSync.ts`).

---

### Task 1: Extension scaffold and the User-Agent rule (spike gate)

**Files:**
- Modify: `web/package.json` (add `wxt`, `@wxt-dev/module-react`, `@tailwindcss/vite`, `@types/chrome` devDependencies; scripts `dev:ext: "wxt"`, `build:ext: "wxt build"`, `zip:ext: "wxt zip"`)
- Create: `web/wxt.config.ts`
- Create: `web/extension/entrypoints/background.ts`
- Create: `web/extension/entrypoints/app/index.html`, `web/extension/entrypoints/app/main.tsx` (temporary: one "Test STRATZ" button)
- Create: `web/extension/lib/ua-rule.ts`
- Test: `web/extension/lib/ua-rule.test.ts`
- Modify: `web/.gitignore` (add `.output/`, `.wxt/`), `web/tsconfig.json` (exclude `.output`, `.wxt`)

**Interfaces:**
- Produces: `uaRule(extensionId: string): chrome.declarativeNetRequest.Rule` with `id: 1`, `action: { type: 'modifyHeaders', requestHeaders: [{ header: 'User-Agent', operation: 'set', value: 'STRATZ_API' }] }`, `condition: { requestDomains: ['api.stratz.com'], initiatorDomains: [extensionId], resourceTypes: ['xmlhttprequest'] }`.
- Produces: `installUaRule(dnr = chrome.declarativeNetRequest, id = chrome.runtime.id): Promise<void>` calling `updateDynamicRules({ removeRuleIds: [1], addRules: [uaRule(id)] })`.

- [ ] **Step 1:** Write `ua-rule.test.ts`: `uaRule('abc')` deep-equals the rule above; `installUaRule(fakeDnr, 'abc')` calls `updateDynamicRules` once with `{ removeRuleIds: [1], addRules: [uaRule('abc')] }`.
- [ ] **Step 2:** `npx vitest run extension/lib/ua-rule.test.ts` → FAIL (module not found).
- [ ] **Step 3:** Implement `ua-rule.ts`; `background.ts` = `defineBackground(() => { chrome.runtime.onInstalled.addListener(() => void installUaRule()); chrome.runtime.onStartup.addListener(() => void installUaRule()); })`. `wxt.config.ts`: `srcDir: '.'`, `entrypointsDir: 'extension/entrypoints'`, `modules: ['@wxt-dev/module-react']`, manifest with the Global Constraints permissions, CSP and name; `vite: () => ({ plugins: [tailwindcss()] })`.
- [ ] **Step 4:** Test passes. Add `extension/**/*.test.ts` to the vitest `include` if not picked up by default.
- [ ] **Step 5: Manual spike (gate).** Temporary `app/main.tsx` button POSTs `{"query":"{ player(steamAccountId: <your private id>) { steamAccount { name } matchCount } }"}` with a token typed into an input (not stored). `npm run build:ext`, load `.output/chrome-mv3` unpacked in Chrome, open `chrome-extension://<id>/app.html`, click. Expected: HTTP 200 with data. Then remove the rule (comment out `installUaRule`, reload extension) and click again: expected a 403/blocked response. In DevTools → Network confirm the request header shows `User-Agent: STRATZ_API` with the rule.
  **If the rule does not apply:** drop `initiatorDomains` and keep `requestDomains: ['api.stratz.com']` only, and test again (this would also add the header to other sites' STRATZ calls; note it in the commit message). If that also fails, STOP and report back; do not continue to Task 2.
- [ ] **Step 6:** Commit `feat(ext): WXT scaffold and STRATZ User-Agent rule`.

### Task 2: `@/platform` layer and the full UI in the extension (OpenDota only)

**Files:**
- Create: `web/src/platform/types.ts`, `web/src/platform/next.tsx`, `web/src/platform/extension.tsx`
- Create: `web/src/platform/hash-router.tsx`
- Modify: `web/tsconfig.json` paths: `"@/platform": ["./src/platform/next.tsx"]` before `"@/*"`
- Modify: `web/wxt.config.ts` vite `resolve.alias`: `{ '@/platform': <abs>/src/platform/extension.tsx, '@': <abs>/src }` (platform first)
- Modify: `web/src/components/AppShell.tsx` (Link, usePathname from `@/platform`), `web/src/components/charts/EChart.tsx` (`lazy` from `@/platform`)
- Modify: `web/src/lib/theme-script.ts` — export `applyTheme(): void` and build `THEME_SCRIPT` as `` `(${applyTheme.toString()})()` `` so the logic exists once
- Create: `web/extension/entrypoints/app/theme.ts` — calls `applyTheme()`; loaded first in `app/index.html` as `<script type="module" src="./theme.ts">` (MV3 forbids inline scripts)
- Replace: `web/extension/entrypoints/app/main.tsx` — mounts `Providers` + `HashRoutes` mapping `#/` → `src/app/page.tsx` default export, `#/matches` → `matches/page.tsx`, `#/activity` → `activity/page.tsx`; imports `@/app/globals.css`
- Test: `web/src/platform/hash-router.test.tsx`, `web/src/lib/theme-script.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  export interface Platform {
    Link: (p: { href: string; className?: string; children: ReactNode }) => JSX.Element;
    usePathname(): string;
    lazy<P>(load: () => Promise<{ default: ComponentType<P> }>): ComponentType<P>;
    supportsStratz: boolean;
    tokenStore: TokenStore;
  }
  export interface TokenStore {
    get(): Promise<Record<AccountId, string>>;
    set(accountId: AccountId, token: string): Promise<void>;
    remove(accountId: AccountId): Promise<void>;
    subscribe(fn: () => void): () => void;
  }
  ```
  Each implementation file exports these as named exports: `Link`, `usePathname`, `lazy`, `supportsStratz`, `tokenStore`, plus hook `useTokens(): Record<AccountId, string> | undefined` built on `tokenStore` with `useSyncExternalStore`.
- `next.tsx`: `next/link`, `next/navigation`, `next/dynamic({ ssr: false })`, `supportsStratz = false`, `tokenStore` returns `{}` and no-ops.
- `extension.tsx`: hash router `Link`/`usePathname` (pathname = `location.hash.slice(1) || '/'`), `React.lazy` wrapped in `Suspense fallback={null}`, `supportsStratz = true`, `tokenStore = createChromeTokenStore(chrome.storage.local)`. All four `TokenStore` methods are implemented here; Tasks 5–7 use them.
- Produces: `createChromeTokenStore(area: Pick<chrome.storage.StorageArea, 'get' | 'set'> & { onChanged?: ... }): TokenStore` in `src/platform/chrome-token-store.ts`, key `stratz.tokens`.

- [ ] **Step 1:** Tests: `hash-router.test.tsx` — rendering `Link href="/matches"` produces `<a href="#/matches">`; after `location.hash = '#/activity'` and a `hashchange` event, `usePathname()` returns `/activity`; empty hash → `/`. `chrome-token-store.test.ts` with an in-memory fake area: `set('1','t')` then `get()` → `{ '1': 't' }`; `remove('1')` → `{}`; subscribers fire on set/remove. `theme-script.test.ts`: `THEME_SCRIPT` still contains `d2web.theme` and evaluating it with `localStorage['d2web.theme']='dark'` adds class `dark`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement the files above; switch `AppShell` and `EChart` imports.
- [ ] **Step 4:** `npm test`, `npm run lint`, `npm run build` pass; `npm run build:ext` succeeds.
- [ ] **Step 5:** Manual: load unpacked; open `app.html`; add a public account; Overview, Matches, Activity render with data; theme toggle works with no CSP errors in the console.
- [ ] **Step 6:** Commit `feat(ext): platform layer and full UI in the extension`.

### Task 3: STRATZ client

**Files:**
- Create: `web/src/lib/stratz.ts`
- Test: `web/src/lib/stratz.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export class StratzError extends Error { constructor(public status: number, message: string) }
  export class StratzAuthError extends StratzError {}          // 401 or 403
  export interface StratzClient { query<T>(query: string, variables: Record<string, unknown>): Promise<T> }
  export function createStratzClient(opts: { token: string; fetch?: typeof fetch; gapMs?: number; retryDelayMs?: number; maxRetries?: number }): StratzClient
  ```
  Defaults: `gapMs 250`, `retryDelayMs 2000`, `maxRetries 4`. Returns `json.data`. Throws `StratzError` when `!r.ok` (non-auth) or `data` is missing, message `'STRATZ: ' + (errors joined by '; ' || 'HTTP ' + status)`.

- [ ] **Step 1:** Tests with a fake `fetch` and fake timers:
  - sends POST to `https://api.stratz.com/graphql` with `Authorization: Bearer tok` and JSON body `{ query, variables }`;
  - two concurrent `query` calls → second request starts ≥ 250 ms after the first;
  - 429, 429, 200 → resolves with data after 3 calls; 5×429 → rejects `StratzError` status 429;
  - 401 → rejects `StratzAuthError`; 403 → `StratzAuthError`;
  - 200 with `{ data: {x:1}, errors:[{message:'partial'}] }` → resolves `{x:1}`;
  - 200 with `{ errors:[{message:'bad'}] }` → rejects with message `STRATZ: bad`;
  - for every rejection above, `String(err)` does not contain `tok`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Pacing is a per-client `nextSlot` like `tools/stratz-proxy.mjs`.
- [ ] **Step 4:** Tests pass.
- [ ] **Step 5:** Commit `feat: STRATZ GraphQL client`.

### Task 4: STRATZ normalizer

**Files:**
- Create: `web/src/lib/normalize-stratz.ts`
- Create: `web/src/lib/__fixtures__/stratz-matches.json`, `web/src/lib/__fixtures__/stratz-match.json`
- Test: `web/src/lib/normalize-stratz.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const Q_MATCHES: string   // from index.html Q_MATCHES, plus `avatar` already present
  export const Q_MATCH: string     // from index.html Q_MATCH
  export const Q_VERIFY: string    // query ($id: Long!) { player(steamAccountId: $id) { steamAccount { name } matchCount } }
  export interface StratzMatchesPage { player: { steamAccount: StratzSteamAccount | null; matches: StratzMatch[] | null } | null }
  export function stratzProfile(acc: StratzSteamAccount | null, accountId: AccountId): AccountProfile | null
  export function stratzSummary(m: StratzMatch, accountId: AccountId): MatchSummary | null   // null if the account is not in m.players
  export function stratzDetail(m: StratzMatchFull): MatchDetail
  ```
  `stratzSummary` builds an `OdPlayerMatch` (as `stratzToRaw` in `index.html` does) and calls the existing `toSummary`, then overrides `position` with the exact STRATZ value (`POSITION_n` → n, else fall back to `estimatePosition`). Mode/lobby/lane maps (`STRATZ_MODES`, `STRATZ_LOBBIES`, `STRATZ_LANES`) are copied from `index.html`. `stratzDetail` builds the OpenDota-shaped object like `index.html`'s `stratzDetail` and returns `toDetail(...)`. `rankTier` = `seasonRank`.

- [ ] **Step 1:** Capture fixtures: run `STRATZ_TOKEN=… node tools/stratz-probe.mjs <one account> --raw` (or a one-off fetch with `Q_MATCHES` take 3 and `Q_MATCH`), keep 3 matches, replace every `steamAccountId` except the owner's with 1001..1009 and names with `Player N`. Owner id in fixtures: `123456789`.
- [ ] **Step 2:** Tests: summary of fixture match 0 has `key '123456789:<id>'`, `win` matching `didRadiantWin`/`isRadiant`, numeric `gameMode`/`lobbyType`, `position` 1–5 equal to the fixture's `POSITION_n`, `partySize` counted from `partyId`; a match without the owner → `null`; enum given as a number passes through; detail has 10 players, `radiantScore` = sum of radiant kills, `items` length 6, `radiantGoldAdv` = `radiantNetworthLeads`; `stratzProfile(null, id)` → `null`.
- [ ] **Step 3:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 4:** Commit `feat: convert STRATZ matches to Manta records`.

### Task 5: Sync from STRATZ

**Files:**
- Create: `web/src/lib/sync-stratz.ts`
- Modify: `web/src/lib/db.ts` (`SyncState.status` adds `'token-expired'`)
- Modify: `web/src/lib/sync.ts` (`syncAccount` deps gain `stratz?: StratzClient`; `PRIVATE_MESSAGE` text)
- Modify: `web/src/hooks/useSync.ts` (`runSync` reads `tokenStore.get()`, builds one `StratzClient` per token, cached by token; after a removed-mid-sync account, also `tokenStore.remove(id)`)
- Test: `web/src/lib/sync-stratz.test.ts`, extend `web/src/lib/sync.test.ts`

**Interfaces:**
- Consumes: `StratzClient`, `StratzAuthError` (Task 3); `Q_MATCHES`, `stratzSummary`, `stratzProfile` (Task 4); `tokenStore` (Task 2).
- Produces: `fetchStratzHistory(client: StratzClient, accountId: AccountId, stopAt: number | null, onPage?: (count: number) => void): Promise<{ profile: AccountProfile | null; summaries: MatchSummary[] }>` — pages `take 100, skip += 100` newest first, stops when a page is shorter than 100 or contains a match with `startDateTime <= stopAt`.
- `syncAccount` with `deps.stratz`: `stopAt` = newest stored record `startTime` for the account (or `null`); writes every result's `toRecord` part to `records` (lifetime) and summaries within `SUMMARY_DAYS` to `summaries`; status `ok` (or `private` with message "STRATZ returned no matches for this account." if none at all); on `StratzAuthError` → status `'token-expired'`, error `'STRATZ token expired or revoked. Paste a new one in Manage accounts.'`, previous rows untouched. Constants still load from OpenDota.
- `PRIVATE_MESSAGE` becomes: `'No public match data. This account may have "Expose Public Match Data" turned off in Dota 2. The Manta browser extension can show it with a STRATZ token.'` (website); in the extension, `'No public match data. Add a STRATZ token for this account in Manage accounts.'` — choose via `supportsStratz`.

- [ ] **Step 1:** Tests in `sync-stratz.test.ts` with a fake `StratzClient` serving pages from fixtures: first sync with 250 matches → 3 page calls, 250 records; second sync with 2 newer matches → 1 page call; auth error → status `token-expired`, earlier records still present; account with zero matches → status `private`. In `sync.test.ts`: without `deps.stratz` behavior is unchanged (existing tests); with it, the OpenDota client's `/players/...` endpoints are never called.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3:** `useSync` test (extend `useSync.test.ts`): with a fake platform token store holding a token for account `1`, `runSync` passes a `stratz` client for `1` and none for `2`; removing `1` during its sync removes its rows and its token.
- [ ] **Step 4:** `npm test`, `npm run build` pass.
- [ ] **Step 5:** Commit `feat: sync tokened accounts from STRATZ`.

### Task 6: Match detail from STRATZ

**Files:**
- Modify: `web/src/hooks/useMatchDetail.ts` (signature `useMatchDetail(matchId: number | null, accountId?: AccountId)`)
- Modify: `web/src/components/matches/MatchDetailView.tsx` (`{ matchId, accountId }`), `web/src/components/matches/MatchTable.tsx:152` (pass `open.accountId`)
- Test: extend `web/src/hooks/useMatchDetail.test.tsx`

**Interfaces:**
- Consumes: `useTokens()` (Task 2), `createStratzClient` (Task 3), `Q_MATCH`, `stratzDetail` (Task 4).
- Behavior: cache lookup unchanged; if `accountId` has a token → STRATZ `Q_MATCH`, else OpenDota. Query key `['match', matchId, viaStratz]`.

- [ ] **Step 1:** Tests: with a token for the account, detail comes from the fake STRATZ fetch and OpenDota fetch is not called; without, OpenDota as before.
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** Commit `feat: match details from STRATZ for tokened accounts`.

### Task 7: Token management UI

**Files:**
- Create: `web/src/components/StratzTokenField.tsx`
- Modify: `web/src/components/AccountsDialog.tsx` (render `StratzTokenField` per account row when `supportsStratz`; `onRemove` also `tokenStore.remove(id)`; add a one-line note under the OpenDota key: "Raises OpenDota rate limits. Does not unlock private accounts.")
- Modify: `web/src/lib/stratz.ts` (add `verifyToken`)
- Test: `web/src/components/StratzTokenField.test.tsx`, extend `AccountsDialog.test.tsx`, extend `stratz.test.ts`

**Interfaces:**
- Produces: `verifyToken(token: string, accountId: AccountId, fetchImpl?: typeof fetch): Promise<{ ok: true; name: string | null; matchCount: number } | { ok: false; reason: 'invalid' | 'network' }>` using `Q_VERIFY`. `matchCount === 0` → caller shows warning "STRATZ sees no matches for this account with this token. Make sure you generated it while logged in as this account." but still allows saving.
- `StratzTokenField({ accountId, status }: { accountId: AccountId; status: SyncState['status'] | undefined })`: shows "Connected" / "Expired" / "No token"; a password input + Save (calls `verifyToken`, then `tokenStore.set`, then `syncAll(true)`); Remove; a "How do I get a token?" disclosure with the copy from the spec (log into stratz.com as that account in another browser profile or private window, open stratz.com/api, copy the token; it lets Manta read your STRATZ data; revoke it on stratz.com/api) and "Powered by STRATZ".

- [ ] **Step 1:** Tests: invalid token → error text shown, store not written; valid → store written, status shows "Connected"; `matchCount 0` → warning shown and saved; Remove clears; website platform (`supportsStratz=false`) → no token field rendered; the token value never appears in rendered text after save (input cleared).
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** Manual in the extension: paste a real token on a private account → matches appear after sync; paste garbage → error.
- [ ] **Step 4:** Commit `feat(ext): per-account STRATZ token management`.

### Task 8: Popup, icons, packaging

**Files:**
- Create: `web/extension/entrypoints/popup/index.html`, `web/extension/entrypoints/popup/main.tsx`, `web/src/components/PopupView.tsx`
- Create: `web/extension/public/icon/{16,32,48,128}.png` generated from `web/src/app/icon.svg`
- Modify: `web/wxt.config.ts` (icons, `action.default_popup`)
- Modify: `web/README.md` (build, load unpacked, zip)
- Test: `web/src/components/PopupView.test.tsx`

**Interfaces:**
- Consumes: `useProfiles`, `useRecords` (existing `useData.ts`), `useSync`.
- `PopupView`: one row per account (avatar, name or id, last match W/L and relative time, status text for `token-expired`/`private`/`error`), buttons "Open Manta" (`chrome.tabs.create({ url: chrome.runtime.getURL('/app.html') })`, passed in as a prop `onOpen` for testability) and "Refresh" (`syncAll(true)`). Width 320px. No charts.

- [ ] **Step 1:** Tests: renders a row per account with the latest record's result; `token-expired` row shows "Token expired"; clicking "Open Manta" calls `onOpen`.
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** `npm run zip:ext` produces a zip under `.output/`; manual: popup opens, "Open Manta" opens the app tab.
- [ ] **Step 4:** Commit `feat(ext): popup, icons and packaging`.
