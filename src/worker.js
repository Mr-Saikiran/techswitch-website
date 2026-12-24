// techswitch.in is a static site; this Worker only answers /wealthily/api/* (and the old
// /finadvizor/api/* for app installs from before the rename; see run_worker_first in wrangler.jsonc).
// Everything else is served from public/ by the assets binding.
//
// GET  /wealthily/api/fetch?url=<link>       statement fetcher (below)
// GET  /wealthily/api/nav?isin=A,B           latest mutual fund NAVs from AMFI      (wealthily/prices.js)
// GET  /wealthily/api/crypto-prices          coin prices in INR from CoinDCX         (wealthily/prices.js)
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

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_JSON = 16 * 1024;
const APP_ORIGINS = new Set(['capacitor://localhost', 'https://localhost', 'http://localhost']);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const m = /^\/(wealthily|finadvizor)\/api\/(.*)$/.exec(url.pathname);
    if (!m) return env.ASSETS.fetch(request);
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
