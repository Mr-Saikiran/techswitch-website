// Money, number and date formatting, plus a forgiving number parser.

export const CURRENCIES = {
  INR: { locale: 'en-IN', label: 'Indian rupee (₹)' },
  USD: { locale: 'en-US', label: 'US dollar ($)' },
  EUR: { locale: 'en-IE', label: 'Euro (€)' },
  GBP: { locale: 'en-GB', label: 'British pound (£)' },
  AED: { locale: 'en-AE', label: 'UAE dirham (AED)' },
  SGD: { locale: 'en-SG', label: 'Singapore dollar (S$)' },
  CAD: { locale: 'en-CA', label: 'Canadian dollar (C$)' },
  AUD: { locale: 'en-AU', label: 'Australian dollar (A$)' },
};

let currency = 'INR';
let fmt = null;
let fmtCompact = null;

export function setCurrency(code) {
  currency = CURRENCIES[code] ? code : 'INR';
  fmt = fmtCompact = null;
}
export const getCurrency = () => currency;
export const getLocale = () => CURRENCIES[currency].locale;

export function money(n, { compact = false } = {}) {
  if (!Number.isFinite(n)) return '—';
  if (compact) {
    fmtCompact ??= new Intl.NumberFormat(getLocale(), { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 });
    return fmtCompact.format(n);
  }
  fmt ??= new Intl.NumberFormat(getLocale(), { style: 'currency', currency, maximumFractionDigits: 0 });
  return fmt.format(Math.round(n));
}

export function pct(n, digits = 0) {
  if (!Number.isFinite(n)) return '—';
  return `${(n * 100).toFixed(digits)}%`;
}

export function plural(n, word, many = `${word}s`) {
  return `${n} ${n === 1 ? word : many}`;
}

export function duration(months) {
  if (!Number.isFinite(months)) return 'never';
  if (months < 12) return plural(months, 'month');
  const y = Math.floor(months / 12);
  const m = months % 12;
  return m ? `${plural(y, 'year')} ${plural(m, 'month')}` : plural(y, 'year');
}

/** The calendar month `offset` months from now, e.g. "Mar 2027". */
export function monthLabel(offset, from = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth() + offset, 1);
  return d.toLocaleDateString(getLocale(), { month: 'short', year: 'numeric' });
}

/**
 * Reads "12,500", "12.5k", "1.2L" (lakh), "2cr" (crore), "₹ 4,500", "$1.5m".
 * Returns 0 for anything it can't read.
 */
export function num(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (v == null) return 0;
  const s = String(v).toLowerCase().replace(/[,\s₹$€£]|inr|usd|eur|gbp|aed|sgd|cad|aud|rs\.?/g, '');
  const m = s.match(/^(-?\d*\.?\d+)(k|l|lakh|lakhs|lac|cr|crore|crores|m|mn)?$/);
  if (!m) return 0;
  const mult = { k: 1e3, l: 1e5, lakh: 1e5, lakhs: 1e5, lac: 1e5, cr: 1e7, crore: 1e7, crores: 1e7, m: 1e6, mn: 1e6 }[m[2]] ?? 1;
  return parseFloat(m[1]) * mult;
}

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const sum = (xs, f = (x) => x) => xs.reduce((a, x) => a + f(x), 0);
