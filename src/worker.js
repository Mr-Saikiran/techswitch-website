// techswitch.in is a static site; this Worker only answers /finadvizor/api/* (see run_worker_first
// in wrangler.jsonc). Everything else is served from public/ by the assets binding.
//
// GET /finadvizor/api/fetch?url=<https link to a statement>
//   Fetches a PDF or CSV statement that the browser cannot read itself because the host sends no
//   CORS headers (for example the signed storage links in Axio / Walnut reports). Only https,
//   only PDF or text, at most 20 MB. Nothing is logged or stored. The response carries no CORS
//   headers except for the FinAdvizor phone apps, so other websites cannot read through it.
const MAX_BYTES = 20 * 1024 * 1024;
const APP_ORIGINS = new Set(['capacitor://localhost', 'https://localhost', 'http://localhost']);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/finadvizor/api/fetch') return fetchStatement(request, url);
    if (url.pathname.startsWith('/finadvizor/api/')) return text(404, 'Not found');
    return env.ASSETS.fetch(request);
  },
};

function headers(request, extra = {}) {
  const h = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...extra };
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
      res = await fetch(target, { redirect: 'manual', headers: { accept: 'application/pdf,text/csv,text/plain;q=0.9,*/*;q=0.5', 'user-agent': 'FinAdvizor statement import' } });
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
