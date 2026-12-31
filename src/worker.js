// techswitch.in and its app subdomains are static sites served from public/ by the assets binding.
// This Worker runs first on every request (run_worker_first in wrangler.jsonc) to:
//   - serve each app subdomain from its folder (APPS below), and move the old techswitch.in/<folder>
//     addresses there with a 301;
//   - answer /wealthily/api/* (and the old /finadvizor/api/* for app installs from before the rename)
//     on both techswitch.in and wealthily.techswitch.in.
//
// GET  techswitch.in/wealthily-move          hands data saved at the old address to the new one (wealthily/page.js)
// GET  /wealthily/api/fetch?url=<link>       statement fetcher (below)
// GET  /wealthily/api/nav?isin=A,B           latest mutual fund NAVs from AMFI      (wealthily/prices.js)
// GET  /wealthily/api/crypto-prices          coin prices in INR, CoinDCX or WazirX  (wealthily/prices.js)
// POST /wealthily/api/relay/<exchange>       device-signed crypto balance request    (wealthily/relay.js)
// *    /wealthily/api/aa/...                 Account Aggregator gateway              (wealthily/aa.js)
// The old /finadvizor/api/* paths answer the same way, for app installs from before the rename.
//
// GET /wealthily/api/fetch?url=<https link to a statement>
//   Fetches a PDF or CSV statement that the browser cannot read itself because the host sends no
//   CORS headers (for example the signed storage links in Axio / Walnut reports). Only https,
//   only PDF or text, at most 20 MB. Nothing is logged or stored. The response carries no CORS
//   headers except for the Wealthily phone apps, so other websites cannot read through it.
import { navs, cryptoPrices } from './wealthily/prices.js';
import { relay } from './wealthily/relay.js';
import { handleAa } from './wealthily/aa.js';
import { secure, movePage } from './wealthily/page.js';

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_JSON = 16 * 1024;
const APP_ORIGINS = new Set(['capacitor://localhost', 'https://localhost', 'http://localhost']);

// Each app lives on its own subdomain; its files stay in public/<folder>/. On a subdomain, /x is
// served from /<folder>/x, so blogs.techswitch.in/ is public/blogs/index.html. Paths that already
// start with /<folder> pass through, because the apps' own pages link to them that way.
const APEX = 'techswitch.in';
const APPS = {
  'blogs.techswitch.in': '/blogs',
  'bestsplits.techswitch.in': '/splits',
  'wealthily.techswitch.in': '/wealthily',
  'oursociety.techswitch.in': '/oursociety',
  'upihub.techswitch.in': '/upihub',
};
const FOLDER_HOST = Object.fromEntries(Object.entries(APPS).map(([host, folder]) => [folder, host]));
FOLDER_HOST['/finadvizor'] = 'wealthily.techswitch.in';
const HOST_ALIASES = { 'finadvizor.techswitch.in': 'wealthily.techswitch.in', 'www.techswitch.in': APEX };
// files every page shares (styles, the logo, the light/dark switch), served from the site root
const SHARED = /^\/(site\.css|base\.css|tokens\.css|mode\.js|home-badge\.js|404\.html|img\/)/;
// old blog addresses on techswitch.in (/<slug>, /rss.xml, /archive) go to the blog
const OLD_BLOG = /^\/(rss\.xml|archive|blog)(\/.*)?$/;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const alias = HOST_ALIASES[url.hostname];
    if (alias) return Response.redirect(`https://${alias}${url.pathname}${url.search}`, 301);

    const folder = APPS[url.hostname];
    if (folder) {
      // on a subdomain, /x means /<folder>/x
      if (url.pathname !== folder && !url.pathname.startsWith(folder + '/')) url.pathname = folder + url.pathname;
    } else if (url.hostname === APEX) {
      if (url.pathname === '/wealthily-move') return movePage();
      const moved = apexRedirect(url);
      if (moved) return Response.redirect(moved, 301);
    }

    const m = /^\/(wealthily|finadvizor)\/api\/(.*)$/.exec(url.pathname);
    if (!m && folder === '/wealthily') return secure(await serveApp(request, env, url, folder));
    if (!m) return folder ? serveApp(request, env, url, folder) : env.ASSETS.fetch(new Request(url, request));
    const route = m[2];
    if (route === 'fetch') return fetchStatement(request, url);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: headers(request, { 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' }) });
    }
    try {
      if (route === 'nav' && request.method === 'GET') {
        return json(request, await navs((url.searchParams.get('isin') || '').split(',').map((s) => s.trim().toUpperCase()), ctx), 200, 'public, max-age=1800');
      }
      if (route === 'crypto-prices' && request.method === 'GET') return json(request, await cryptoPrices(ctx), 200, 'public, max-age=60');
      if (route.startsWith('relay/') && request.method === 'POST') {
        const input = await readJson(request);
        if (!input) return json(request, { error: 'Send a JSON body under 16 KB.' }, 400);
        const out = await relay(route.slice(6), input);
        return out.error ? json(request, { error: out.error }, out.code) : json(request, out);
      }
      if (route === 'aa' || route.startsWith('aa/')) {
        const out = await handleAa(route.slice(3), request, env, url);
        return json(request, out.body, out.status);
      }
    } catch (e) {
      return json(request, { error: e.message || 'Something went wrong.' }, 502);
    }
    return json(request, { error: 'Not found' }, 404);
  },
};

// techswitch.in/<folder>/x moves to <subdomain>/x. The Wealthily API stays answering on
// techswitch.in too, because the phone apps call https://techswitch.in/wealthily/api/ directly.
function apexRedirect(url) {
  const p = url.pathname;
  if (/^\/(wealthily|finadvizor)\/api\//.test(p)) return null;
  const folder = Object.keys(FOLDER_HOST).find((f) => p === f || p.startsWith(f + '/'));
  if (folder) return `https://${FOLDER_HOST[folder]}${p.slice(folder.length) || '/'}${url.search}`;
  const old = OLD_BLOG.exec(p);
  if (old) return `https://blogs.techswitch.in/${old[1] === 'rss.xml' ? 'rss.xml' : (old[2] || '/').replace(/^\//, '')}`;
  return null;
}

// Serve /<folder>/x. Shared files (styles, logo) that are not in the folder come from the root.
// Redirects the assets layer makes (a missing trailing slash) keep the visitor on the subdomain.
async function serveApp(request, env, url, folder) {
  let res = await env.ASSETS.fetch(new Request(url, request));
  const bare = url.pathname.slice(folder.length);
  if (res.status === 404 && SHARED.test(bare)) {
    const shared = new URL(url); shared.pathname = bare;
    res = await env.ASSETS.fetch(new Request(shared, request));
  }
  const loc = res.headers.get('location');
  if (loc && res.status >= 300 && res.status < 400) {
    const to = new URL(loc, url);
    if (to.pathname.startsWith(folder + '/') || to.pathname === folder) to.pathname = to.pathname.slice(folder.length) || '/';
    const out = new Response(res.body, res);
    out.headers.set('location', to.pathname + to.search);
    return out;
  }
  return res;
}

function json(request, body, status = 200, cache) {
  return new Response(JSON.stringify(body), { status, headers: headers(request, { 'content-type': 'application/json; charset=utf-8', ...(cache ? { 'cache-control': cache } : {}) }) });
}

async function readJson(request) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_JSON) return null;
  const body = await request.text();
  if (body.length > MAX_JSON) return null;
  try { const v = JSON.parse(body); return v && typeof v === 'object' ? v : null; } catch { return null; }
}

function headers(request, extra = {}) {
  const h = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...extra };
  if (!extra['cache-control']) h['cache-control'] = 'no-store';
  const origin = request.headers.get('origin');
  if (origin && APP_ORIGINS.has(origin)) { h['access-control-allow-origin'] = origin; h.vary = 'origin'; }
  return h;
}
const text = (status, body, request) => new Response(body, { status, headers: request ? headers(request, { 'content-type': 'text/plain; charset=utf-8' }) : { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

function allowedTarget(raw) {
  let target;
  try { target = new URL(raw); } catch { return null; }
  if (target.protocol !== 'https:' || target.username || target.password || target.port) return null;
  const host = target.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) return null;
  if (/^[\d.]+$/.test(host) || host.includes(':') || host.startsWith('[')) return null; // IP literals
  if (host === 'techswitch.in' || host.endsWith('.techswitch.in')) return null;
  return target;
}

async function fetchStatement(request, url) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: headers(request, { 'access-control-allow-methods': 'GET', 'access-control-max-age': '600' }) });
  if (request.method !== 'GET') return text(405, 'Use GET', request);
  let target = allowedTarget(url.searchParams.get('url') || '');
  if (!target) return text(400, 'Give an https link to a PDF or CSV statement.', request);

  let res;
  for (let hops = 0; ; hops++) {
    try {
      res = await fetch(target, { redirect: 'manual', headers: { accept: 'application/pdf,text/csv,text/plain;q=0.9,*/*;q=0.5', 'user-agent': 'Wealthily statement import' } });
    } catch {
      return text(502, 'Could not reach that link.', request);
    }
    if (res.status < 300 || res.status > 399) break;
    const next = res.headers.get('location');
    target = next && hops < 4 ? allowedTarget(new URL(next, target).href) : null;
    if (!target) return text(502, 'That link redirects somewhere it cannot be fetched from.', request);
  }
  if (!res.ok) return text(res.status === 403 || res.status === 404 || res.status === 410 ? res.status : 502, res.status === 403 || res.status === 410 ? 'The link was refused. Links to reports often expire; get a fresh one.' : `The link answered ${res.status}.`, request);
  if (Number(res.headers.get('content-length') || 0) > MAX_BYTES) return text(413, 'That file is larger than 20 MB.', request);

  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) { reader.cancel(); return text(413, 'That file is larger than 20 MB.', request); }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { body.set(c, at); at += c.byteLength; }

  const isPdf = body[0] === 0x25 && body[1] === 0x50 && body[2] === 0x44 && body[3] === 0x46; // %PDF
  const type = (res.headers.get('content-type') || '').toLowerCase();
  const isText = !isPdf && /^(text\/|application\/(csv|vnd\.ms-excel))/.test(type) && !/html/.test(type);
  if (!isPdf && !isText) return text(415, 'That link is not a PDF or CSV file.', request);
  return new Response(body, { status: 200, headers: headers(request, { 'content-type': isPdf ? 'application/pdf' : 'text/plain; charset=utf-8', 'content-disposition': 'attachment' }) });
}
