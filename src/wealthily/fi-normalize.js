// Turns Account Aggregator financial-information (FI) data into Wealth Ally holdings.
// The data follows ReBIT's FI schemas (https://specifications.rebit.org.in/), whichever AA or FIU
// gateway delivered it, as JSON (Setu) or as the XML/JSON the FIP sent. Field names vary slightly in
// case and nesting between FIPs, so values are looked up loosely.

const lower = (o) => (o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v])) : {});
const get = (o, ...keys) => {
  for (const k of keys) {
    const v = lower(o)[k.toLowerCase()];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
};
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const n = (v) => {
  const x = parseFloat(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(x) ? x : 0;
};
const day = (v) => (v ? String(v).slice(0, 10) : null);
// Setu's JSON names the account type in lower case ("deposit", "mutualfunds", "equities"…); map it to ReBIT's FI types.
const TYPE_MAP = {
  deposit: 'DEPOSIT', term_deposit: 'TERM_DEPOSIT', 'term-deposit': 'TERM_DEPOSIT', termdeposit: 'TERM_DEPOSIT',
  recurring_deposit: 'RECURRING_DEPOSIT', 'recurring-deposit': 'RECURRING_DEPOSIT', recurringdeposit: 'RECURRING_DEPOSIT',
  mutualfunds: 'MUTUAL_FUNDS', mutual_funds: 'MUTUAL_FUNDS', 'mutual-funds': 'MUTUAL_FUNDS', equities: 'EQUITIES', etf: 'ETF',
  nps: 'NPS', insurance_policies: 'INSURANCE_POLICIES', 'insurance-policies': 'INSURANCE_POLICIES', govt_securities: 'GOVT_SECURITIES',
  bonds: 'BONDS', debentures: 'DEBENTURES', cp: 'CP', cd: 'CD', sip: 'SIP',
};
const fiTypeOf = (raw) => { const t = String(raw || '').trim(); return TYPE_MAP[t.toLowerCase()] || t.toUpperCase(); };
const title = (s) => String(s || '').toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\b(Ltd|Etf|Psu|Sbi|Hdfc|Icici|Uti|Lic|Idfc|Nps)\b/gi, (w) => w.toUpperCase());

/** Holdings within an account's summary: summary.investment.holdings.holding[] (or variations). */
function innerHoldings(summary) {
  const inv = get(summary, 'investment') || summary;
  const hs = get(inv, 'holdings') || get(summary, 'holdings');
  return list(get(hs, 'holding') ?? hs);
}

/** One AA account ({ fiType, fipName, maskedAccNumber, data: { account: { profile, summary } } }) → holdings. */
export function accountHoldings(acc, today = new Date().toISOString().slice(0, 10)) {
  const data = acc.data?.account || acc.data?.Account || acc.account || acc.data || {};
  const fiType = fiTypeOf(acc.fiType || get(data, 'type'));
  const summary = get(data, 'summary') || {};
  const masked = acc.maskedAccNumber || get(data, 'maskedAccNumber') || '';
  // FIP ids look like "HDFC-FIP" or "SBI-FIP-UAT"; keep the bank part.
  const fip = String(acc.fipName || acc.fipID || acc.fipId || '').replace(/[-_ ]?FIP\b.*$/i, '').replace(/[-_]+/g, ' ').trim();
  const last4 = String(masked).replace(/\D/g, '').slice(-4);
  const base = { institution: title(fip), account: last4 ? `••${last4}` : masked, asOf: day(get(summary, 'balanceDateTime', 'valuationDate', 'navDate')) || today };
  const out = [];

  if (fiType === 'DEPOSIT') {
    const kind = String(get(summary, 'type') || 'SAVINGS').toUpperCase();
    out.push({ ...base, type: 'bank', name: `${title(fip) || 'Bank'} ${kind === 'CURRENT' ? 'current' : 'savings'}`, value: n(get(summary, 'currentBalance')), details: { kind: kind === 'CURRENT' ? 'current' : 'savings' } });
  } else if (fiType === 'TERM_DEPOSIT' || fiType === 'RECURRING_DEPOSIT') {
    out.push({
      ...base, type: 'fd', name: `${title(fip) || 'Bank'} ${fiType === 'TERM_DEPOSIT' ? 'fixed deposit' : 'recurring deposit'}`,
      value: n(get(summary, 'currentValue', 'currentBalance', 'principalAmount')), invested: n(get(summary, 'principalAmount')),
      details: { rate: n(get(summary, 'interestRate')) || undefined, maturesOn: day(get(summary, 'maturityDate')) || undefined, maturityAmount: n(get(summary, 'maturityAmount')) || undefined },
    });
  } else if (fiType === 'MUTUAL_FUNDS') {
    for (const h of innerHoldings(summary)) {
      const units = n(get(h, 'closingUnits', 'units'));
      const nav = n(get(h, 'nav'));
      if (!(units > 0)) continue;
      out.push({
        ...base, type: 'mf', name: title(get(h, 'schemeName', 'schemeDescription', 'isinDescription') || get(h, 'schemeCode') || 'Mutual fund'),
        isin: get(h, 'isin'), units, price: nav, value: Math.round(units * nav * 100) / 100,
        institution: title(get(h, 'amc') || fip), account: get(h, 'folioNo') || base.account, asOf: day(get(h, 'navDate')) || base.asOf,
      });
    }
    const cost = n(get(summary, 'costValue'));
    const total = out.reduce((t, h) => t + h.value, 0);
    if (cost && total) for (const h of out) h.invested = Math.round(cost * (h.value / total));
  } else if (fiType === 'EQUITIES' || fiType === 'ETF') {
    for (const h of innerHoldings(summary)) {
      const units = n(get(h, 'units', 'quantity'));
      const price = n(get(h, 'lastTradedPrice', 'nav', 'rate'));
      if (!(units > 0)) continue;
      out.push({ ...base, type: 'stock', name: title(get(h, 'isinDescription', 'issuerName') || get(h, 'isin')), isin: get(h, 'isin'), units, price, value: Math.round(units * price * 100) / 100 });
    }
  } else if (fiType === 'NPS') {
    const profile = get(data, 'profile') || {};
    const holder = list(get(get(profile, 'holders') || {}, 'holder'))[0] || {};
    const value = n(get(summary, 'currentValue', 'totalValue'));
    const equity = n(get(summary, 'equityAssetValue'));
    const details = value && equity ? { equityPct: Math.round((equity / value) * 100) } : {};
    out.push({ ...base, type: 'nps', name: 'NPS', account: get(holder, 'pran', 'maskedPranId') || base.account, value, details });
  } else if (fiType === 'GOVT_SECURITIES' || fiType === 'BONDS' || fiType === 'DEBENTURES' || fiType === 'CP' || fiType === 'CD') {
    out.push({ ...base, type: 'bond', name: title(get(summary, 'isinDescription') || fiType.replace('_', ' ')), value: n(get(summary, 'currentValue', 'faceValue')) });
  } else if (fiType === 'INSURANCE_POLICIES') {
    // Most policies have no cash value to add to net worth; endowment and ULIPs report a surrender value.
    const v = n(get(summary, 'surrenderValue', 'fundValue', 'currentValue'));
    if (v) out.push({ ...base, type: 'insurance', name: title(get(summary, 'policyName') || 'Insurance policy'), value: v });
  }
  return out.filter((h) => h.value > 0).map((h) => ({ ...h, key: `aa|${fiType}|${h.isin || ''}|${fip}|${h.account || ''}|${h.name}` }));
}

/** A whole session response (Setu's shape: { fips: [{ fipID, fipName?, accounts: [...] }] }) → holdings + an account list. */
export function sessionHoldings(session) {
  const holdings = [];
  const accounts = [];
  for (const fip of list(session?.fips || session?.FI || session?.data)) {
    for (const acc of list(fip.accounts || fip.data)) {
      const st = acc.FIstatus || acc.status;
      if (st && !['READY', 'DELIVERED'].includes(st) && !acc.data) continue;
      const a = { ...acc, fipID: fip.fipID || fip.fipId || acc.fipID, fipName: acc.fipName || fip.fipName || fip.fipID || fip.fipId };
      accounts.push({ fip: a.fipName, fiType: fiTypeOf(a.fiType || a.data?.account?.type), masked: a.maskedAccNumber, status: st || 'READY' });
      holdings.push(...accountHoldings(a));
    }
  }
  return { holdings, accounts };
}
