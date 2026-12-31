# techswitch.in

The TechSwitch site: the home page (services, the work, UPI Hub, contact) and the blog at `/blogs`, served as static files from Cloudflare.

```
public/                 everything Cloudflare serves
  index.html            home page
  site.css              page styles (Hallmark stamp in the first lines)
  tokens.css, base.css  design tokens, light and dark
  mode.js               light/dark toggle
  blogs/                generated: index, one folder per post, rss.xml
  upihub/               UPI Hub demo and download page (/upihub/)
  upihub/privacy/       UPI Hub privacy policy (the Play Store listing links here)
  splits/               Workout Splits planner (/splits/), copied by scripts/sync-splits.mjs
  wealthily/            Wealthily money app (/wealthily/), copied by scripts/sync-wealthily.mjs
  _redirects, 404.html  generated: old Hashnode URLs → /blogs/<slug>/
content/hashnode-rss.xml  snapshot of the Hashnode feed the blog is built from
content/posts/            posts written here, merged with the feed
scripts/build-blog.mjs    builds public/blogs from the feed
scripts/serve.mjs         local preview that honours _redirects
wrangler.jsonc            Cloudflare Worker (static assets only)
```

## Why the blog is built from RSS

Hashnode's GraphQL API now needs a Pro plan for every request, reads included. The RSS feed is free and carries each post's full HTML, so `build-blog.mjs` turns it into static pages under `/blogs`. A snapshot of the feed from 28 Oct 2026 (6 posts) is checked in at `content/hashnode-rss.xml`, so the build never depends on Hashnode being up.

## Run it locally

```bash
npm run build
```

```bash
npm run dev
```

Then open http://localhost:8788.

## Move techswitch.in from Hashnode to Cloudflare

Do these in order. The feed snapshot is already taken, so nothing is lost when Hashnode lets go of the domain.

1. **Hashnode:** blog dashboard → Domain → remove `techswitch.in`. The blog falls back to its `*.hashnode.dev` address; note it down.
2. **Cloudflare DNS** for `techswitch.in`: delete the record that points at Hashnode (usually a CNAME or A record to `hashnode.network`). Leave mail records (MX, SPF, DKIM) alone, so `contact@techswitch.in` keeps working.
3. **Deploy:**

   ```bash
   npm install
   ```

   ```bash
   npx wrangler login
   ```

   ```bash
   npm run deploy
   ```

   `wrangler.jsonc` attaches `techswitch.in` as the Worker's custom domain on deploy. To serve `www.techswitch.in` as well, add a second route with `"pattern": "www.techswitch.in"`.
4. **Check:** `https://techswitch.in/blogs/`, one post, and an old address such as `https://techswitch.in/understanding-memory-leaks-in-java-jvm`, which should 301 to `/blogs/understanding-memory-leaks-in-java-jvm/`.

## Publishing a new post

Keep writing on Hashnode. For each new post, set its canonical URL (post settings → "originally published at") to `https://techswitch.in/blogs/<slug>/`, so search engines credit techswitch.in and not the hashnode.dev copy. Then:

```bash
npm run refresh -- https://<your-blog>.hashnode.dev/rss.xml
```

```bash
npm run deploy
```

`refresh` updates the snapshot, rebuilds `/blogs`, the redirects and the three newest posts on the home page.

### Posts written here instead of on Hashnode

A post can also live in this repo as `content/posts/<slug>.html`: a JSON comment with the title, brief, date and tags, then the post's HTML body. See `content/posts/claude-ccar-f-certification-sample-questions.html`. `npm run build` merges these posts with the feed. A local post wins over a feed post with the same slug. The quiz cards (`.quiz`, with the answer in a `<details>`) are styled in `site.css`.

## Deploying from GitHub

`.github/workflows/deploy.yml` runs `npm run deploy` on every push to `master`
(and on **Actions → Deploy → Run workflow**). It needs two repository secrets
(**Settings → Secrets and variables → Actions**):

- `CLOUDFLARE_API_TOKEN`: Cloudflare dashboard → My Profile → API Tokens →
  Create Token → **Edit Cloudflare Workers** template, with the account and
  the `techswitch.in` zone.
- `CLOUDFLARE_ACCOUNT_ID`: shown on the Workers & Pages overview page.

Without them the workflow only builds and warns. Deploying by hand with
`npm run deploy` keeps working either way.

## UPI Hub page

`/upihub/` links the APK straight from the UPI Hub GitHub release, so no binary lives in this repo. For a new version, update the version, file name, download URL and SHA-256 in `public/upihub/index.html` (the SHA-256 is in the release's `SHA256SUMS`). The iPhone card links the unsigned preview IPA on the same release (SHA-256 in `SHA256SUMS-ios`); swap it for a TestFlight or App Store link once the app is signed. The demo screens (`public/img/upihub-*.webp`, 923 × 2000) are the app tests' own renders: download the `reports-and-screenshots` artifact of the release's Android run and convert `12-picker`, `02-home-scanning`, `05-chooser-enter-amount` and `08-manage-apps`. The nav and footer there are copies of the home page's; the blog build does not refresh them.

## App subdomains

Each app has its own subdomain. The old `techswitch.in/<folder>` addresses redirect there with a 301, keeping the rest of the path and the query string.

| Subdomain | Served from | How |
| --- | --- | --- |
| `blogs.techswitch.in` | `public/blogs/` | this repo's Worker |
| `bestsplits.techswitch.in` | `public/splits/` | this repo's Worker |
| `wealthily.techswitch.in` (and `finadvizor.`, redirected) | `public/wealthily/` | this repo's Worker |
| `oursociety.techswitch.in` | `public/oursociety/` | this repo's Worker |
| `upihub.techswitch.in` | `public/upihub/` | this repo's Worker |
| `cvtuner.techswitch.in` | Vercel (Next.js, basePath `/cvtuner`) | Worker `cvtuner`, repo `Mr-Saikiran/cvtuner`, `deploy/cloudflare/` |
| `equity.techswitch.in` | FastAPI origin (BASE_PATH `/equity`) | Worker `techswitch-equity`, repo `Mr-Saikiran/agentic-zerodha`, `deploy/` |
| `chat.techswitch.in` | Yomate Chat | its own deployment |

How this repo's Worker serves them (`src/worker.js`, `APPS`):

- On a subdomain, `/x` is served from `/<folder>/x`. Paths that already start with `/<folder>` pass through, because the apps' exported pages link to them that way.
- Shared files (`/site.css`, `/img/…`, `/home-badge.js`) not found in the folder come from the site root.
- The Worker runs before the static files (`run_worker_first: true`); otherwise `blogs.techswitch.in/` would get the home page.
- Kept on techswitch.in, not redirected: `/wealthily/api/*`, which the Wealthily phone apps call by full address. In CVTuner's Worker, `/cvtuner/api/*` also stays. Zerodha logins returning to `techswitch.in/wealthily/?kite-return` or `techswitch.in/equity/callback` are forwarded with their query string, so nobody has to edit their Kite app.
- Add an app: put it in `public/<folder>/`, add its host to `APPS` in `src/worker.js`, and add a `custom_domain` route in `wrangler.jsonc`.

Browser storage belongs to an origin, so things the apps saved in a visitor's browser on `techswitch.in` (CVTuner profiles, Workout Splits plans, Wealthily data) don't show up on the subdomains. Wealthily brings its own over: on the first visit it opens `techswitch.in/wealthily-move` (`src/wealthily/page.js`) in a hidden frame and asks for it. Keep that page.

## Home link on the apps

`public/home-badge.js` draws a small TechSwitch mark, fixed in a corner, that links to techswitch.in. Each app keeps its own navigation. It lives in a shadow root, so it doesn't pick up the app's styles, and it lifts itself above an app's fixed bottom bar on phones. Add it with one line before `</body>` (or in `<head>` with `defer`). Apps served by this repo can use `/home-badge.js`; proxied apps (CVTuner, Equity) need the full address, since there `/home-badge.js` would reach the app:

```html
<script src="https://techswitch.in/home-badge.js" defer></script>
```

`data-position="bottom-right"` (or `top-left`, `top-right`) moves it off an app's own controls.

- OurSociety: already in every exported page, at `bottom-right`. Re-add it after a new export from the `oursociety` repo.
- Wealthily: `npm run sync:wealthily` copies the static app from a `wealthily` checkout (default `../wealthily`, else `../finadvizor`; repo `Mr-Saikiran/wealthily`) and adds the line. Run it after each change there, then commit `public/wealthily`.
- Workout Splits: `npm run sync:splits` copies the static app from a `workout-splits` checkout (default `../workout-splits`, repo `Mr-Saikiran/workout-splits`) and adds the line. Run it after each change there, then commit `public/splits`.
- CVTuner and Equity: their proxy Workers add the line to every HTML page with `HTMLRewriter`.
- UPI Hub and the blog use the home page's nav, where the mark beside the wordmark is the home link.

## Work banners

The work slider on the home page uses `public/img/work-*.png`, screenshots of the live apps at 1440 × 900. Equity has a typographic banner in a `data-slot` until its app is back up on Render and a screenshot can replace it.

## Wealthily API

`src/worker.js` answers `/wealthily/api/*` and the old `/finadvizor/api/*`, and `/api/*` on `wealthily.techswitch.in`. The app's pages get their security headers there too (`src/wealthily/page.js`): the Content-Security-Policy lets the app run only its own scripts and call only its own address and `api.anthropic.com`. Nothing is logged or stored. CORS headers go only to the phone apps' origins (`capacitor://localhost`, `https://localhost`), so other websites cannot read through it.

| Route | What it does |
|---|---|
| `GET fetch?url=<https link>` | Downloads a PDF or CSV statement that the browser cannot read because its host sends no CORS headers (for example Axio/Walnut report links). https only, no IP literals or local names, at most 4 redirects, PDF or text only, up to 20 MB. |
| `GET nav?isin=A,B` | Latest mutual fund NAVs from AMFI's `NAVAll.txt`, matched by ISIN (up to 300). Cached for 3 hours. `src/wealthily/prices.js` |
| `GET crypto-prices` | Coin prices in INR from CoinDCX's public ticker, or WazirX's when CoinDCX refuses. Cached for a minute. |
| `POST relay/<id>` | Forwards a request that the app signed on the device to one fixed, read-only endpoint: `coindcx`, `coinswitch`, `wazirx` (balances), `kite-session`, `kite-holdings` and `kite-mf-holdings` (Zerodha shares and Coin mutual funds). Only listed headers, checked for shape, are passed on. API secrets never come here. `src/wealthily/relay.js` |
| `aa/...` | The Account Aggregator gateway, below. `src/wealthily/aa.js`, `src/wealthily/fi-normalize.js` |

### Switching on the Account Aggregator

Only an entity regulated by RBI, SEBI, IRDAI or PFRDA can be a Financial Information User (FIU) on the AA network. The gateway is written for Setu's FIU API (v2), which reaches Finvu, OneMoney and other AAs through one consent. Until its keys are set, `aa/status` answers `configured: false` and the app shows CAS import instead.

1. Create an Account Aggregator FIU product on Setu's Bridge dashboard (sandbox first). Set its redirect to `https://wealthily.techswitch.in/?aa-return`.
2. Add the keys as Worker secrets:

   ```bash
   npx wrangler secret put SETU_CLIENT_ID --env production
   npx wrangler secret put SETU_CLIENT_SECRET --env production
   npx wrangler secret put SETU_PRODUCT_INSTANCE_ID --env production
   ```

3. Optional variables: `SETU_ENV` = `production` once Setu has taken you live (default `sandbox`, whose test AA is `onemoney`), and `AA_HANDLES` = the AAs to offer, comma-separated (default in production `finvu,onemoney`).

Consents are VIEW-mode, 12 months, with a data life of 0. Fetched data is turned into holdings and passed straight back to the device; the gateway keeps nothing but a Setu access token in memory for 25 minutes. Production use needs Setu (or another licensed provider) to onboard you under a regulated FIU.
