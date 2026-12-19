# StatWeaver (web)

Every Dota 2 account you own, in one view.

A Next.js app that combines match statistics from several Dota 2 accounts in one place, using the public [OpenDota](https://www.opendota.com) API. Add accounts by Steam/Dota ID, sync their matches, then browse:

- **Overview** (`/`): per-account and combined summary stats.
- **Matches** (`/matches`): one merged match list with match details.
- **Activity** (`/activity`): lifetime activity history and charts.

## Privacy

Phase 1 has no server-side storage; your account list and match cache live only in your browser (IndexedDB). Your browser talks to `api.opendota.com` directly.

## Development

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # Vitest
npm run lint
npm run build && npm start   # production check
```

## Security headers

`src/proxy.ts` sets a per-request nonce-based Content-Security-Policy plus `Referrer-Policy` and `X-Content-Type-Options`. Nonces need every page rendered per request, so `cacheComponents` / Partial Prerendering are off in `next.config.ts` (the Next.js CSP guide says PPR does not work with nonces).

## Deploy (GitHub + Vercel)

1. Create a **public** GitHub repository (e.g. `dota2-multi-account-panel`) without a README.
2. From the repository root, push the code:
   ```bash
   git remote add origin https://github.com/<you>/dota2-multi-account-panel.git
   git push -u origin main   # or the branch you want to deploy
   ```
3. In Vercel: **Add New... > Project**, import that repository.
4. Set **Root Directory** to `web` (framework preset Next.js is detected automatically; default build settings are fine). No environment variables are needed.
5. Click **Deploy**. After it finishes, open the URL and check the response headers include `content-security-policy`.

Note: Vercel's Hobby plan is for personal, non-commercial use only.

## Browser extension (Chrome, Edge, Brave)

The same UI ships as a Manifest V3 extension that can also read private accounts from STRATZ. Each account's STRATZ token is entered in **Manage accounts** and stays in the extension's `chrome.storage.local`; it is never sent anywhere except `api.stratz.com`. Accounts without a token use OpenDota, like the website.

```bash
npm run build:ext   # builds .output/chrome-mv3
npm run dev:ext     # rebuilds on change
npm run zip:ext     # .output/web-<version>-chrome.zip for the Chrome Web Store / Edge Add-ons
```

To try it: open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose `web/.output/chrome-mv3`. Click the toolbar icon for the popup, or **Open StatWeaver** for the full page.

Code layout: extension entry points live in `extension/entrypoints/` (`app`, `popup`, `background`). Shared code imports host-specific pieces from `@/platform`, which resolves to `src/platform/next.tsx` for the website and tests and to `src/platform/extension.tsx` in `wxt.config.ts`.
