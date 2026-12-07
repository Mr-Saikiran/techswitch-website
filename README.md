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
  finadvizor/           FinAdvizor money tools (/finadvizor/), copied by scripts/sync-finadvizor.mjs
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

## Still to fill in

- **UPI Hub screens:** the three phone screens in the UPI Hub section are built in HTML because the app could not be run here. To swap in real screenshots (1080 × 2160 or similar 1:2 portrait), add this before `</body>` in `public/index.html`:

  ```html
  <script>hallmarkSlots({ 'upihub-scan': '/img/upihub-scan.png', 'upihub-pick': '/img/upihub-pick.png', 'upihub-pay': '/img/upihub-pay.png' })</script>
  ```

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

`/upihub/` links the APK straight from the UPI Hub GitHub release, so no binary lives in this repo. For a new version, update the version, file name, download URL and SHA-256 in `public/upihub/index.html` (the SHA-256 is in the release's `SHA256SUMS`). The iPhone card links the unsigned preview IPA on the same release (SHA-256 in `SHA256SUMS-ios`); swap it for a TestFlight or App Store link once the app is signed. The nav and footer there are copies of the home page's; the blog build does not refresh them.

## Home link on the sub-apps

`public/home-badge.js` draws a small TechSwitch mark, fixed in a corner, that links to the home page. Each app keeps its own navigation. It lives in a shadow root, so it doesn't pick up the app's styles, and it lifts itself above an app's fixed bottom bar on phones. Add it with one line before `</body>` (or in `<head>` with `defer`):

```html
<script src="/home-badge.js" defer></script>
```

`data-position="bottom-right"` (or `top-left`, `top-right`) moves it off an app's own controls.

- `/oursociety/`: already added to every exported page, at `bottom-right`. Re-add it after a new export from the `oursociety` repo.
- `/finadvizor/`: `npm run sync:finadvizor` copies the static app from a `finadvizor` checkout (default `../finadvizor`, repo `Mr-Saikiran/finadvizor`) and adds the line. Run it after each change there, then commit `public/finadvizor`.
- `/splits/`: `npm run sync:splits` copies the static app from a `workout-splits` checkout (default `../workout-splits`, repo `Mr-Saikiran/workout-splits`) and adds the line. Run it after each change there, then commit `public/splits`.
- `/cvtuner` (Worker `cvtuner`, repo `Mr-Saikiran/cvtuner`, `deploy/cloudflare/worker.js`) and `/equity` (Worker `techswitch-equity`, repo `Mr-Saikiran/agentic-zerodha`, `deploy/cloudflare-worker.js`): their proxy Workers add the line to every HTML page with `HTMLRewriter`, so neither app needs a rebuild.
- `/upihub/` and the blog use the home page's nav, where the mark beside the wordmark is the home link.

## Work banners

The work slider on the home page uses `public/img/work-*.png`, screenshots of the live apps at 1440 × 900. Equity has a typographic banner in a `data-slot` until its app is back up on Render and a screenshot can replace it.

## FinAdvizor statement fetcher

`src/worker.js` runs only for `/finadvizor/api/*` (`run_worker_first` in `wrangler.jsonc`); every other request is served straight from `public/`. `GET /finadvizor/api/fetch?url=<https link>` downloads a PDF or CSV statement that the browser cannot read itself because its host sends no CORS headers (for example Axio/Walnut report links). It accepts https only, refuses IP literals and local names, follows at most 4 redirects, returns only PDF or text up to 20 MB, and logs or stores nothing. CORS headers are sent only to the FinAdvizor phone apps' origins, so other websites cannot read through it.
