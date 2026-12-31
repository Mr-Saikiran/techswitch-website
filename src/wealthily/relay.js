// POST /wealthily/api/relay/<exchange>  body { headers, body?, query? }
// Passes a request that Wealthily signed on the user's device to one fixed, read-only endpoint of a
// crypto exchange, because the exchanges don't let web pages call them directly. The secret key never
// comes here: only the public API key and the signature, which are checked for shape, forwarded once
// and not kept. Nothing but the listed headers is forwarded, and only to the listed URL.

const KEY = /^[A-Za-z0-9_\-+/=.]{8,256}$/;
const HEX = (n) => new RegExp(`^[0-9a-f]{${n}}$`, 'i');

export const EXCHANGES = {
  coindcx: {
    url: () => 'https://api.coindcx.com/exchange/v1/users/balances',
    method: 'POST',
    headers: { 'X-AUTH-APIKEY': KEY, 'X-AUTH-SIGNATURE': HEX(64) },
    body: /^\{"timestamp":\d{13}\}$/,
  },
  coinswitch: {
    url: () => 'https://coinswitch.co/trade/api/v2/user/portfolio',
    method: 'GET',
    headers: { 'X-AUTH-APIKEY': KEY, 'X-AUTH-SIGNATURE': HEX(128), 'X-AUTH-EPOCH': /^\d{13}$/ },
  },
  // Zerodha Kite Connect (a personal app is free). The device computes checksum = SHA-256(api_key +
  // request_token + api_secret) itself, so the API secret never comes here either.
  'kite-session': {
    url: () => 'https://api.kite.trade/session/token',
    method: 'POST',
    headers: { 'X-Kite-Version': /^3$/ },
    body: /^api_key=[a-z0-9]{6,64}&request_token=[A-Za-z0-9]{6,64}&checksum=[0-9a-f]{64}$/,
    contentType: 'application/x-www-form-urlencoded',
  },
  'kite-holdings': {
    url: () => 'https://api.kite.trade/portfolio/holdings',
    method: 'GET',
    headers: { 'X-Kite-Version': /^3$/, Authorization: /^token [a-z0-9]{6,64}:[A-Za-z0-9]{6,128}$/ },
  },
  // Mutual funds bought on Zerodha Coin are not in the equity holdings; Kite lists them here.
  'kite-mf-holdings': {
    url: () => 'https://api.kite.trade/mf/holdings',
    method: 'GET',
    headers: { 'X-Kite-Version': /^3$/, Authorization: /^token [a-z0-9]{6,64}:[A-Za-z0-9]{6,128}$/ },
  },
  wazirx: {
    url: (q) => `https://api.wazirx.com/sapi/v1/funds?${q}`,
    method: 'GET',
    headers: { 'X-Api-Key': KEY },
    query: /^recvWindow=\d{1,5}&timestamp=\d{13}&signature=[0-9a-f]{64}$/,
  },
};

export async function relay(id, input) {
  const ex = EXCHANGES[id];
  if (!ex) return { error: 'Unknown exchange', code: 404 };
  const headers = { accept: 'application/json', 'user-agent': 'Wealthily balance sync' };
  for (const [name, re] of Object.entries(ex.headers)) {
    const v = input?.headers?.[name];
    if (typeof v !== 'string' || !re.test(v)) return { error: `Missing or malformed ${name}`, code: 400 };
    headers[name] = v;
  }
  if (ex.body && (typeof input.body !== 'string' || !ex.body.test(input.body))) return { error: 'Malformed body', code: 400 };
  if (ex.query && (typeof input.query !== 'string' || !ex.query.test(input.query))) return { error: 'Malformed query', code: 400 };
  if (ex.body) headers['content-type'] = ex.contentType || 'application/json';

  let res;
  try {
    // Workers accept only "follow" or "manual"; a redirect is never followed, so a key can't be sent elsewhere.
    res = await fetch(ex.url(input.query), { method: ex.method, headers, body: ex.body ? input.body : undefined, redirect: 'manual' });
  } catch {
    return { error: 'Could not reach the exchange', code: 502 };
  }
  if (res.status >= 300 && res.status < 400) return { error: 'The exchange redirected the request; it was not followed', code: 502 };
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  // An HTML page instead of JSON is the exchange's firewall, not its API: the key was never looked at.
  if (!res.ok && data === null && /^\s*<(!doctype|html)/i.test(text)) return { status: res.status, data: null, blocked: true, message: 'The exchange’s firewall turned this request away before checking the key.' };
  const message = res.ok ? undefined : (data && (data.message || data.error || data.msg)) || text.slice(0, 200);
  return { status: res.status, data: res.ok ? data : null, message };
}
