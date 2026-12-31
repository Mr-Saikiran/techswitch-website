// Public prices for Wealth Ally: mutual fund NAVs from AMFI and crypto prices from CoinDCX, or from
// WazirX when CoinDCX's firewall turns this Worker away (it answers 403 to some Cloudflare addresses).
// All upstreams are public and need no key; responses are cached at the edge for a while.

const NAV_URL = 'https://portal.amfiindia.com/spages/NAVAll.txt';
const TICKERS = [
  { source: 'CoinDCX', url: 'https://api.coindcx.com/exchange/ticker', read: (rows) => rows },
  { source: 'WazirX', url: 'https://api.wazirx.com/sapi/v1/tickers/24hr', read: (rows) => rows.map((t) => ({ market: String(t.symbol || '').toUpperCase(), last_price: t.lastPrice })) },
];
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

async function cachedText(url, ttl, ctx) {
  const cache = caches.default;
  const key = new Request(`https://cache.techswitch.in/${encodeURIComponent(url)}`);
  const hit = await cache.match(key);
  if (hit) return hit.text();
  const res = await fetch(url, { headers: { 'user-agent': 'Wealthily price refresh', accept: 'text/plain,application/json' }, cf: { cacheTtl: ttl } });
  if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
  const body = await res.text();
  ctx?.waitUntil?.(cache.put(key, new Response(body, { headers: { 'cache-control': `public, max-age=${ttl}` } })));
  return body;
}

/**
 * NAVAll.txt: a header line, then one line per scheme plan, separated by ";". In late 2026 the columns are
 * "Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date"
 * (older files have no Plan and Option), so the columns are found from the header.
 */
export function parseNavAll(text, wanted) {
  const out = {};
  const lines = text.split(/\r?\n/);
  const head = (lines.find((l) => /Scheme Code/i.test(l)) || '').split(';').map((h) => h.trim().toLowerCase());
  const col = (re, fallback) => { const i = head.findIndex((h) => re.test(h)); return i >= 0 ? i : fallback; };
  const iNav = col(/net asset value|^nav$/, -2);
  const iDate = col(/^date$/, -1);
  const iName = col(/scheme name/, 3);
  const iPlan = col(/^plan$/, -9);
  const iOpt = col(/^option$/, -9);
  for (const line of lines) {
    const p = line.split(';');
    if (p.length < 6) continue;
    const at = (i) => (i < 0 ? p[p.length + i] : p[i]) ?? '';
    const nav = parseFloat(at(iNav));
    if (!Number.isFinite(nav)) continue;
    const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(at(iDate).trim());
    const date = m ? `${m[3]}-${String(MONTHS[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
    const name = [at(iName), iPlan > 0 ? at(iPlan) : '', iOpt > 0 ? at(iOpt) : ''].map((x) => x.trim()).filter(Boolean).join(' - ');
    for (const isin of [p[1].trim(), p[2].trim()]) {
      if (/^IN[A-Z0-9]{10}$/.test(isin) && (!wanted || wanted.has(isin))) out[isin] = { nav, date, name, code: p[0].trim() };
    }
  }
  return out;
}

export async function navs(isins, ctx) {
  const wanted = new Set(isins.filter((i) => /^IN[A-Z0-9]{10}$/.test(i)).slice(0, 300));
  if (!wanted.size) return { navs: {} };
  return { navs: parseNavAll(await cachedText(NAV_URL, 3 * 3600, ctx), wanted), source: 'AMFI' };
}

/** Last traded price in INR per coin: INR markets first, else the USDT market × USDT/INR. */
export function inrPrices(ticker) {
  const prices = {};
  const usdt = {};
  for (const t of ticker) {
    const market = String(t.market || '');
    const last = parseFloat(t.last_price);
    if (!Number.isFinite(last) || last <= 0) continue;
    if (market.endsWith('INR')) prices[market.slice(0, -3)] = last;
    else if (market.endsWith('USDT')) usdt[market.slice(0, -4)] = last;
  }
  const rate = prices.USDT;
  if (rate) for (const [coin, p] of Object.entries(usdt)) if (!prices[coin]) prices[coin] = p * rate;
  prices.INR = 1;
  return prices;
}

export async function cryptoPrices(ctx) {
  const problems = [];
  for (const { source, url, read } of TICKERS) {
    try {
      const prices = inrPrices(read(JSON.parse(await cachedText(url, 60, ctx))));
      if (Object.keys(prices).length > 1) return { prices, source };
      problems.push(`${source} sent no prices`);
    } catch (e) {
      problems.push(e.message);
    }
  }
  throw new Error(`No exchange sent prices (${problems.join('; ')}). Try again in a few minutes.`);
}
