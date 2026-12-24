// Account Aggregator gateway for Wealth Ally: /wealthily/api/aa/...
//
// Under RBI's Account Aggregator framework only a regulated entity (registered with RBI, SEBI, IRDAI or
// PFRDA) may be a Financial Information User (FIU) and request data. So this gateway does nothing until a
// licensed FIU gateway's keys are set as Worker secrets. It is written for Setu's FIU API (v2), which
// reaches several AAs (Finvu, OneMoney, saafe…) through one consent flow:
//
//   SETU_CLIENT_ID, SETU_CLIENT_SECRET, SETU_PRODUCT_INSTANCE_ID   from Setu's Bridge dashboard
//   SETU_ENV          "sandbox" (default) or "production"
//   AA_HANDLES        optional, comma-separated AA handles to offer, e.g. "finvu,onemoney"
//
// Consents are VIEW-mode with a data life of 0, and fetched data is passed straight back to the device
// that asked: nothing is stored here. The device keeps the consent id; anyone without it learns nothing.
//
//   GET  aa/status          → { configured, provider, sandbox, aas, fiTypes }
//   POST aa/consents        { mobile, aa, fiTypes, months, redirect } → { id, url, status }
//   GET  aa/consents/:id    → { id, status }
//   POST aa/sessions        { consentId, months } → { id, status }
//   GET  aa/sessions/:id    → { id, status, holdings, accounts }
import { sessionHoldings } from './fi-normalize.js';

export const FI_TYPES = ['DEPOSIT', 'TERM_DEPOSIT', 'RECURRING_DEPOSIT', 'MUTUAL_FUNDS', 'EQUITIES', 'ETF', 'NPS', 'INSURANCE_POLICIES', 'GOVT_SECURITIES', 'SIP'];
const AA_NAMES = { finvu: 'Finvu', onemoney: 'OneMoney', saafe: 'saafe', 'anumati': 'Anumati', camsfinserv: 'CAMS Finserv', 'nadl': 'NESL (NADL)' };
const ID = /^[A-Za-z0-9-]{8,64}$/;
const TOKEN_URL = 'https://orgservice-prod.setu.co/v1/users/login';

const setu = (env) => {
  const prod = String(env.SETU_ENV || '').toLowerCase() === 'production';
  return {
    configured: Boolean(env.SETU_CLIENT_ID && env.SETU_CLIENT_SECRET && env.SETU_PRODUCT_INSTANCE_ID),
    sandbox: !prod,
    base: prod ? 'https://fiu.setu.co' : 'https://fiu-sandbox.setu.co',
    handles: (env.AA_HANDLES ? String(env.AA_HANDLES).split(',') : prod ? ['finvu', 'onemoney'] : ['onemoney']).map((s) => s.trim().toLowerCase()).filter(Boolean),
  };
};

// Setu's access tokens last about 30 minutes; keep one per isolate for 25.
let token = null;
async function accessToken(env) {
  if (token && token.until > Date.now() && token.client === env.SETU_CLIENT_ID) return token.value;
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', client: 'bridge' },
    body: JSON.stringify({ clientID: env.SETU_CLIENT_ID, grant_type: 'client_credentials', secret: env.SETU_CLIENT_SECRET }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw Object.assign(new Error('The Account Aggregator gateway refused its credentials.'), { status: 502 });
  token = { value: data.access_token, until: Date.now() + 25 * 60 * 1000, client: env.SETU_CLIENT_ID };
  return token.value;
}

async function call(env, method, path, body) {
  const cfg = setu(env);
  const res = await fetch(cfg.base + path, {
    method,
    headers: { authorization: `Bearer ${await accessToken(env)}`, 'x-product-instance-id': env.SETU_PRODUCT_INSTANCE_ID, 'content-type': 'application/json', accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) token = null;
  if (!res.ok) {
    const msg = data?.errorMsg || data?.message || data?.error?.message || `The gateway answered ${res.status}`;
    throw Object.assign(new Error(msg), { status: res.status === 404 ? 404 : 502 });
  }
  return data;
}

const isoDay = (d) => d.toISOString().replace(/\.\d{3}Z$/, '.000Z');
function range(months) {
  const m = Math.min(Math.max(parseInt(months, 10) || 12, 1), 24);
  const to = new Date();
  const from = new Date(to);
  from.setUTCMonth(from.getUTCMonth() - m);
  return { from: isoDay(from), to: isoDay(to) };
}

/** The AA app sends people back here; only techswitch.in (or the host the request came to) may be used. */
function safeRedirect(raw, url) {
  try {
    const r = new URL(raw);
    const ok = r.protocol === 'https:' && (r.hostname === 'techswitch.in' || r.hostname === 'www.techswitch.in' || r.host === url.host);
    return ok ? r.href : null;
  } catch {
    return null;
  }
}

export async function handleAa(sub, request, env, url) {
  const cfg = setu(env);
  const method = request.method;
  const parts = sub.split('/').filter(Boolean);
  try {
    if (parts[0] === 'status' && method === 'GET') {
      return {
        status: 200,
        body: { configured: cfg.configured, provider: cfg.configured ? 'Setu' : null, sandbox: cfg.sandbox, aas: cfg.handles.map((id) => ({ id, name: AA_NAMES[id] || id })), fiTypes: FI_TYPES },
      };
    }
    if (!cfg.configured) return { status: 503, body: { error: 'The Account Aggregator gateway is not switched on.' } };

    if (parts[0] === 'consents' && parts.length === 1 && method === 'POST') {
      const input = await request.json().catch(() => ({}));
      const mobile = String(input.mobile || '');
      if (!/^[6-9]\d{9}$/.test(mobile)) return { status: 400, body: { error: 'Give a 10-digit Indian mobile number.' } };
      const aa = String(input.aa || cfg.handles[0]);
      if (!cfg.handles.includes(aa)) return { status: 400, body: { error: 'That Account Aggregator is not offered.' } };
      const fiTypes = [...new Set((Array.isArray(input.fiTypes) ? input.fiTypes : []).map(String))].filter((t) => FI_TYPES.includes(t));
      if (!fiTypes.length) return { status: 400, body: { error: 'Choose at least one kind of account.' } };
      const redirectUrl = safeRedirect(String(input.redirect || ''), url);
      if (!redirectUrl) return { status: 400, body: { error: 'That return address is not allowed.' } };
      const c = await call(env, 'POST', '/v2/consents', {
        consentDuration: { unit: 'MONTH', value: '12' },
        vua: `${mobile}@${aa}`,
        dataRange: range(input.months),
        context: [],
        redirectUrl,
        fiTypes,
        consentMode: 'VIEW',
        dataLife: { unit: 'MONTH', value: '0' },
      });
      return { status: 200, body: { id: c.id, url: c.url, status: c.status || 'PENDING' } };
    }

    if (parts[0] === 'consents' && parts.length === 2 && method === 'GET') {
      if (!ID.test(parts[1])) return { status: 400, body: { error: 'Bad consent id.' } };
      const c = await call(env, 'GET', `/v2/consents/${parts[1]}`);
      return { status: 200, body: { id: c.id || parts[1], status: c.status } };
    }

    if (parts[0] === 'sessions' && parts.length === 1 && method === 'POST') {
      const input = await request.json().catch(() => ({}));
      if (!ID.test(String(input.consentId || ''))) return { status: 400, body: { error: 'Bad consent id.' } };
      const s = await call(env, 'POST', '/v2/sessions', { consentId: input.consentId, dataRange: range(input.months), format: 'json' });
      return { status: 200, body: { id: s.id, status: s.status || 'PENDING' } };
    }

    if (parts[0] === 'sessions' && parts.length === 2 && method === 'GET') {
      if (!ID.test(parts[1])) return { status: 400, body: { error: 'Bad session id.' } };
      const s = await call(env, 'GET', `/v2/sessions/${parts[1]}`);
      const done = s.status === 'COMPLETED' || s.status === 'PARTIAL';
      const { holdings, accounts } = done ? sessionHoldings(s) : { holdings: [], accounts: [] };
      return { status: 200, body: { id: s.id || parts[1], status: s.status, holdings, accounts } };
    }
    return { status: 404, body: { error: 'Not found' } };
  } catch (e) {
    return { status: e.status || 502, body: { error: e.message || 'The Account Aggregator gateway failed.' } };
  }
}
