// Statement import: turns bank, card and expense-app statements (PDF text, CSV or pasted text)
// into transactions, checks them for duplicates, transfers and anomalies, and turns the ones
// that count as spending into monthly expense rows for the leak detector.
// Pure functions with no DOM access; js/importer.js does the reading and fetching.
import { categorize, CATEGORIES } from './spending.js';

// ---------- column headers ----------
const HEADERS = [
  ['date', /^((txn|tran|trans|transaction|posting|post|booking|value)\.?\s*)?date(\s*(&|and|\/)\s*time)?$/],
  ['desc', /^(place|description|narration|particulars|details|transaction details|transaction description|merchant|merchant name|payee|remarks|transaction remarks|name)$/],
  ['amount', /^(amount|amt|transaction amount|txn amount)(\s*[([].*[)\]])?$/],
  ['debit', /^(debit|debits|withdrawal|withdrawals|withdrawal amt|withdrawal amount|debit amount|debit amt|dr amount|money out|paid out|spent)(\s*[([].*[)\]])?$/],
  ['credit', /^(credit|credits|deposit|deposits|deposit amt|deposit amount|credit amount|credit amt|cr amount|money in|paid in|received)(\s*[([].*[)\]])?$/],
  ['type', /^(dr\s*\/\s*cr|cr\s*\/\s*dr|type|txn type|transaction type|debit\s*\/\s*credit)$/],
  ['account', /^(account|account name|card|mode|payment mode|source)$/],
  ['category', /^category$/],
  ['tags', /^tags?$/],
  ['note', /^(notes?|memo)$/],
  ['expense', /^expense$/],
  ['income', /^income$/],
  ['time', /^time$/],
  ['balance', /^(balance|closing balance|running balance|available balance)(\s*[([].*[)\]])?$/],
  ['ref', /^(ref|reference|ref no|chq|cheque|chq\s*\/\s*ref\s*no|cheque no|chq no|receipt|utr|value dt)$/],
];

export function headerKey(text) {
  const t = String(text || '').toLowerCase().replace(/[.:]+$/, '').replace(/\./g, '').replace(/\s+/g, ' ').trim();
  for (const [key, re] of HEADERS) if (re.test(t)) return key;
  return null;
}

// A header names a date column and an amount (or debit/credit) column, and at least one more.
function isHeader(keys) {
  const set = new Set(keys.filter(Boolean));
  return set.has('date') && (set.has('amount') || set.has('debit') || set.has('credit')) && set.size >= 3;
}

// ---------- dates and amounts ----------
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');
const year4 = (y) => (y < 100 ? 2000 + y : y);
const TIME = /(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/i;

/** Parses the date (and time, if any) at the start of a cell. order: 'dmy' or 'mdy' for 01/02/2026. */
export function parseDate(text, order = 'dmy') {
  const s = String(text || '').trim();
  let y, m, d, rest;
  let r;
  if ((r = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?!\d)/))) {
    const [a, b] = [+r[1], +r[2]];
    [d, m] = order === 'mdy' ? [b, a] : [a, b];
    y = year4(+r[3]);
  } else if ((r = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})\.?[\s,-]+(\d{2}|\d{4})(?!\d)/i)) && MONTHS[r[2].slice(0, 3).toLowerCase()]) {
    [d, m, y] = [+r[1], MONTHS[r[2].slice(0, 3).toLowerCase()], year4(+r[3])];
  } else if ((r = s.match(/^([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/i)) && MONTHS[r[1].slice(0, 3).toLowerCase()]) {
    [m, d, y] = [MONTHS[r[1].slice(0, 3).toLowerCase()], +r[2], +r[3]];
  } else return null;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1990 && y <= 2100)) return null;
  rest = s.slice(r[0].length);
  let time = '';
  const t = rest.match(TIME);
  if (t) {
    let h = +t[1];
    const ap = (t[3] || rest.match(/\b(am|pm)\b/i)?.[1] || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    if (h < 24) time = `${pad(h)}:${t[2]}`;
  }
  return { date: `${y}-${pad(m)}-${pad(d)}`, time };
}

/** "1,23,456.78", "₹ 500", "(250.00)", "-99", "1,000.00 Cr" → { value, negative, marker: 'cr'|'dr'|null } */
export function parseAmount(text) {
  const s = String(text ?? '').replace(/\b(inr|rs|usd|eur|gbp|aed|sgd|cad|aud)\b\.?/gi, '').replace(/[₹$€£]/g, '').trim();
  const m = s.match(/(-|\()?\s*(\d[\d,]*(?:\.\d+)?|\.\d+)\s*\)?\s*(cr|dr)?\b/i);
  if (!m) return null;
  const value = Number(m[2].replace(/,/g, ''));
  if (!Number.isFinite(value)) return null;
  return { value, negative: !!m[1], marker: m[3] ? m[3].toLowerCase() : null };
}

/** Day/month order for the whole document: month-first only if some date cannot be day-first. */
export function dateOrder(texts) {
  let dmyOk = true, mdyOk = true;
  for (const t of texts) {
    const r = String(t || '').trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/);
    if (!r) continue;
    if (+r[2] > 12) dmyOk = false;
    if (+r[1] > 12) mdyOk = false;
  }
  return !dmyOk && mdyOk ? 'mdy' : 'dmy';
}

// ---------- PDF text (positioned items) ----------
const FOOTER = /^(page\s*\d+(\s*(of|\/)\s*\d+)?|\d+\s*(of|\/)\s*\d+|image#\d+)$/i;

/** Groups positioned text items into lines, top to bottom. */
export function toLines(items, tolerance = 2) {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const it of sorted) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line.y - it.y) <= tolerance) line.items.push(it);
    else lines.push({ y: it.y, items: [it] });
  }
  for (const l of lines) l.items.sort((a, b) => a.x - b.x);
  return lines;
}
const lineText = (line) => line.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();

// Header cells on one line; neighbouring words are joined when that makes a known header ("Withdrawal Amt.").
function headerColumns(line) {
  const its = line.items;
  const cols = [];
  for (let i = 0; i < its.length; i++) {
    let key = headerKey(its[i].str), end = i;
    for (let j = i + 1; j < Math.min(its.length, i + 4) && its[j].x - (its[j - 1].x + its[j - 1].w) < 8; j++) {
      const k = headerKey(its.slice(i, j + 1).map((t) => t.str).join(' '));
      if (k) { key = k; end = j; }
    }
    const x0 = its[i].x, x1 = its[end].x + its[end].w;
    cols.push({ key, x0, x1 });
    i = end;
  }
  if (!isHeader(cols.map((c) => c.key))) return null;
  // Column ranges meet halfway between neighbouring header centres.
  const centres = cols.map((c) => (c.x0 + c.x1) / 2);
  return cols.map((c, i) => ({ key: c.key, left: i ? (centres[i - 1] + centres[i]) / 2 : -Infinity, right: i < cols.length - 1 ? (centres[i] + centres[i + 1]) / 2 : Infinity }));
}

// What a column can hold: right-aligned numbers often run past their heading into the next column.
const NUMBER = /^[-(]?\s*(?:₹|rs\.?|inr)?\s*\d[\d,]*(?:\.\d+)?\s*\)?\s*(cr|dr)?$/i;
const fits = (key, str) => {
  const s = String(str).trim();
  if (key === 'amount' || key === 'debit' || key === 'credit' || key === 'balance') return NUMBER.test(s) || s === '-';
  if (key === 'type') return /^(dr|cr|debit|credit|d|c)$/i.test(s);
  if (key === 'expense' || key === 'income') return /^(yes|no|y|n|-)$/i.test(s);
  return !(NUMBER.test(s) && /\d{2,}/.test(s) && (key === 'desc' || key === 'account' || key === 'category' || key === 'tags')) || key === 'desc';
};

function columnOf(cols, it) {
  const a = it.x, b = it.x + Math.max(it.w, 0.5);
  const ranked = cols.map((c) => ({ c, overlap: Math.min(b, c.right) - Math.max(a, c.left) })).sort((p, q) => q.overlap - p.overlap);
  const near = ranked.filter((r) => r.overlap > -Math.max(12, it.w));
  return (near.find((r) => fits(r.c.key, it.str)) || ranked[0]).c;
}

/**
 * Reads statement rows from PDF pages of positioned text items ({ str, x, y, w, h }, y upwards).
 * Rows are anchored on the cells of the date column; every other cell joins the row whose band
 * (from just above its date to just above the next date) holds it, so multi-line cells work.
 * Returns { rows, period, layout: 'table' | 'lines' }.
 */
export function rowsFromPages(pages) {
  const allLines = pages.map((items) => toLines(items.filter((t) => String(t.str).trim() && !FOOTER.test(String(t.str).trim()))));
  const period = findPeriod(allLines.flat().map(lineText).join('\n'));
  const order = dateOrder(allLines.flat().flatMap((l) => l.items.map((i) => i.str)));
  const rows = [];
  let cols = null;
  for (const lines of allLines) {
    let top = Infinity;
    for (const l of lines) {
      const h = headerColumns(l);
      if (h) { cols = h; top = l.y - 1; break; }
    }
    if (!cols) continue;
    const dateCol = cols.find((c) => c.key === 'date');
    const items = lines.flatMap((l) => l.items).filter((t) => t.y < top);
    const anchors = items.filter((t) => columnOf(cols, t) === dateCol && parseDate(t.str, order)).sort((a, b) => b.y - a.y);
    if (!anchors.length) continue;
    const gaps = anchors.slice(1).map((a, i) => anchors[i].y - a.y).sort((a, b) => a - b);
    const gap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 24;
    const bandTop = (k) => (k === 0 ? Math.min(top, anchors[0].y + (anchors[0].h || 8) + gap * 0.4) : anchors[k].y + (anchors[k].h || 8) + 3);
    anchors.forEach((a, k) => {
      const hi = bandTop(k);
      const lo = k + 1 < anchors.length ? bandTop(k + 1) : a.y - gap;
      const cells = {};
      for (const t of items.filter((t) => t.y <= hi && t.y > lo).sort((p, q) => q.y - p.y || p.x - q.x)) {
        const c = columnOf(cols, t);
        if (!c.key || c.key === 'balance' || c.key === 'ref') continue;
        cells[c.key] = cells[c.key] ? `${cells[c.key]} ${t.str}` : t.str;
      }
      cells.date = [a.str, ...items.filter((t) => t !== a && t.y <= hi && t.y > lo && columnOf(cols, t) === dateCol).map((t) => t.str)].join(' ');
      rows.push(cells);
    });
  }
  if (rows.length) return { rows, period, order, layout: 'table' };
  // No recognisable table: one transaction per line that starts with a date and has an amount.
  const lineRows = allLines.flat().map((l) => rowFromLine(lineText(l), order)).filter(Boolean);
  return { rows: lineRows, period, order, layout: 'lines' };
}

// ---------- CSV and pasted text ----------
export function splitCsv(text) {
  const src = String(text || '').replace(/^﻿/, '');
  const first = src.split(/\r?\n/).find((l) => l.trim()) || '';
  const delim = [',', ';', '\t', '|'].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"' && !cell.trim()) quoted = true;
    else if (ch === delim) { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell.trim()); cell = '';
      if (row.some((c) => c)) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c)) rows.push(row);
  return rows;
}

/** CSV, TSV or plain text lines → { rows, period, layout }. */
export function rowsFromText(text) {
  const table = splitCsv(text);
  const order = dateOrder(table.map((r) => r[0]).concat(table.flat()));
  const period = findPeriod(String(text || ''));
  const h = table.findIndex((r) => r.length > 2 && isHeader(r.map(headerKey)));
  if (h >= 0) {
    const keys = table[h].map(headerKey);
    const rows = table.slice(h + 1).map((r) => {
      const cells = {};
      keys.forEach((k, i) => { if (k && k !== 'balance' && k !== 'ref' && r[i]) cells[k] = cells[k] ? `${cells[k]} ${r[i]}` : r[i]; });
      return cells;
    }).filter((c) => c.date && parseDate(c.date, order));
    return { rows, period, order, layout: 'table' };
  }
  const rows = String(text || '').split(/\r?\n/).map((l) => rowFromLine(l.trim(), order)).filter(Boolean);
  return { rows, period, order, layout: 'lines' };
}

// "05/10/2026 UPI-SWIGGY-12345 450.00 12,300.50 Cr": date first; the amount is the last number before
// a running balance when there are two or more.
function rowFromLine(line, order) {
  const d = parseDate(line, order);
  if (!d) return null;
  const m = line.match(/^\S+(\s+\d{1,2}:\d{2}(:\d{2})?(\s*[ap]m)?)?/i);
  let rest = line.slice(m[0].length);
  const nums = [...rest.matchAll(/(?:^|\s)(-?(?:₹|rs\.?|inr)?\s?\(?\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})\)?|-?(?:₹|rs\.?|inr)?\s?\(?\d+\.\d{1,2}\)?|\(?\d{1,3}(?:,\d{2,3})+\)?)(\s*(cr|dr)\b)?/gi)];
  if (!nums.length) return null;
  const pick = nums.length >= 2 ? nums[nums.length - 2] : nums[0];
  const desc = rest.slice(0, nums[0].index).replace(/\s+/g, ' ').trim();
  if (!desc) return null;
  return { date: line.slice(0, m[0].length), desc, amount: pick[1] + (pick[2] || ''), guess: true };
}

function findPeriod(text) {
  const m = String(text).match(/(?:from|period|statement period|for the period)\s*:?\s*(.{6,24}?)(?:\s+(?:to|till|until)\s*:?|\s+[–-]\s+)\s*(.{6,24})/i);
  if (!m) return null;
  const order = dateOrder([m[1], m[2]]);
  const a = parseDate(m[1].trim(), order), b = parseDate(m[2].trim(), order);
  return a && b && a.date <= b.date ? { from: a.date, to: b.date } : null;
}

// ---------- transactions ----------
const yesNo = (v) => (/^\s*y(es)?\s*$/i.test(v || '') ? true : /^\s*no?\s*$/i.test(v || '') ? false : null);
const clean = (v) => String(v || '').replace(/\s+/g, ' ').trim();
// Some exports put an icon glyph before the category name ("🏠 RENTS" comes out as "Ἶ RENTS").
const cleanCategory = (v) => { const c = clean(String(v || '').replace(/[^\x20-\x7E]/g, ' ')); return /[a-z]{2}/i.test(c) ? c.toUpperCase() : ''; };

/** Raw cells → transactions. Amount direction: DR/CR column, debit/credit columns, Cr/Dr marker, then sign. */
export function toTransactions(rows, { order = 'dmy', source = 's' } = {}) {
  const parsed = rows.map((r) => ({ r, amt: parseAmount(r.amount), deb: parseAmount(r.debit), cre: parseAmount(r.credit) }));
  const signed = parsed.some((p) => p.amt?.negative);
  const out = [];
  parsed.forEach(({ r, amt, deb, cre }, i) => {
    const d = parseDate(`${r.date || ''} ${r.time || ''}`, order);
    if (!d) return;
    let amount, dir;
    const type = clean(r.type).toLowerCase();
    if (deb?.value || cre?.value) {
      dir = deb?.value ? 'debit' : 'credit';
      amount = deb?.value || cre.value;
    } else if (amt) {
      amount = amt.value;
      if (/^(cr|credit|c|deposit|in)\b/.test(type)) dir = 'credit';
      else if (/^(dr|debit|d|withdrawal|out)\b/.test(type)) dir = 'debit';
      else if (amt.marker) dir = amt.marker === 'cr' ? 'credit' : 'debit';
      else if (signed) dir = amt.negative ? 'debit' : 'credit';
      else dir = 'debit';
    } else return;
    const desc = clean(r.desc) || clean(r.note) || 'Transaction';
    out.push({
      id: `${source}-${i}`,
      date: d.date,
      time: d.time,
      desc,
      amount: Math.round(amount * 100) / 100,
      dir,
      account: clean(r.account),
      srcCategory: cleanCategory(r.category),
      tags: clean(r.tags),
      note: clean(r.note && r.desc ? r.note : ''),
      expense: yesNo(r.expense),
      income: yesNo(r.income),
      guess: !!r.guess,
    });
  });
  return out;
}

// Statement categories that the keyword match cannot place.
const SOURCE_CATEGORY = [
  [/EMI|LOAN/, 'debt'], [/RENT/, 'housing'], [/GROCER/, 'groceries'], [/FOOD|DRINK|DINING|RESTAURANT/, 'dining'],
  [/^BILLS?$|UTILIT|RECHARGE|ELECTRIC|WATER/, 'energy'], [/TRAVEL|TRANSPORT|FUEL|CAB|TAXI/, 'transport'], [/SHOPPING|APPAREL|ELECTRONIC/, 'shopping'],
  [/ENTERTAIN|MOVIE/, 'entertainment'], [/HEALTH|MEDIC|PHARMA/, 'health'], [/INSURANCE/, 'insurance'],
  [/EDUCATION|KIDS|FAMILY|SCHOOL/, 'family'], [/SUBSCRIPTION/, 'subscriptions'], [/FEE|CHARGE/, 'fees'],
];
// Keyword matches that beat the statement's own category ("NETFLIX" under Entertainment is a
// subscription); weaker ones ("water", "jio") only fill in when the statement has no category.
const STRONG = new Set(['subscriptions', 'delivery', 'fees', 'insurance', 'habits', 'entertainment']);
export function suggestCategory(t) {
  const k = categorize(t.desc);
  if (STRONG.has(k)) return k;
  for (const [re, key] of SOURCE_CATEGORY) if (re.test(t.srcCategory)) return key;
  return k;
}

const TRANSFER = /\b(self transfer|own account|bank to bank|within banks?|account transfer|transfer to self|fund transfer to own|sweep|credit card (bill )?payment|card (bill )?payment|cc (bill )?payment|bill payment|wallet load|add money|neft to self)\b/i;
const TRANSFER_CATEGORY = /^(TRANSFER|ACCOUNT TRANSFER|SELF TRANSFER|BILL PAYMENT|CREDIT CARD PAYMENT|RECHARGE|WALLET)$/;
const INCOME = /\b(salary|payroll|sal cr|wages|stipend|pension|rent received|rental income|dividend|interest (credit|paid)|freelance|invoice)\b/i;
const isTransfer = (t) => TRANSFER.test(t.desc) || TRANSFER_CATEGORY.test(t.srcCategory);
const isCardAccount = (a) => /credit|card/i.test(a || '');
const normDesc = (s) => String(s || '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
export const merchantKey = (s) => normDesc(s).split(' ').filter((w) => w.length > 1 && !/^(UPI|POS|NEFT|IMPS|RTGS|ACH|NACH|ECS|ATM|VPS|IPS|BIL|ONL|PAYMENT|TO|FROM|BY|TXN|REF)$/.test(w)).slice(0, 3).join(' ') || normDesc(s) || 'OTHER';
const dayDiff = (a, b) => Math.abs((Date.parse(a) - Date.parse(b)) / 86400000);

/**
 * Finds what needs a look. Returns Map id → [{ kind, label, detail }], where kind is one of
 * duplicate, transfer, zero, large, guess, uncategorised. Run on the current (edited) rows.
 */
export function findIssues(txns) {
  const issues = new Map();
  const add = (t, kind, label, detail) => { if (!issues.has(t.id)) issues.set(t.id, []); issues.get(t.id).push({ kind, label, detail }); };
  const index = new Map(txns.map((t, i) => [t.id, i + 1]));

  // Same direction, day, time, amount, place and account: a copy.
  const seen = new Map();
  const dupOf = new Map();
  for (const t of txns) {
    const key = [t.dir, t.date, t.time, t.amount, normDesc(t.desc), t.account].join('|');
    if (seen.has(key)) {
      const first = seen.get(key);
      dupOf.set(t.id, first.id);
      add(t, 'duplicate', t.time ? 'Duplicate' : 'Possible duplicate', `Same ${t.time ? 'time' : 'day'}, amount and place as row ${index.get(first.id)}.`);
    } else seen.set(key, t);
  }

  // A debit matched by an equal credit within 3 days on another account: money moved between your own
  // accounts (a card bill paid from the bank, a top-up). Either side must look like a transfer.
  const time = (t) => Date.parse(`${t.date}T${t.time || '12:00'}`);
  const debits = txns.filter((t) => t.dir === 'debit' && !dupOf.has(t.id) && t.amount > 0);
  const paired = new Set();
  for (const c of txns.filter((t) => t.dir === 'credit' && !dupOf.has(t.id) && t.amount > 0 && (isTransfer(t) || isCardAccount(t.account)))) {
    const cardBill = isCardAccount(c.account) && isTransfer(c);
    const best = debits
      .filter((d) => !paired.has(d.id) && d.amount === c.amount && d.account !== c.account && dayDiff(c.date, d.date) <= 3 && (isTransfer(d) || cardBill))
      .sort((a, b) => (isTransfer(b) - isTransfer(a)) || Math.abs(time(a) - time(c)) - Math.abs(time(b) - time(c)))[0];
    if (!best) continue;
    paired.add(best.id);
    add(best, 'transfer', 'Card bill or transfer', `Matches the ${c.desc} credit on ${c.account || 'another account'} (row ${index.get(c.id)}). The spending itself is counted where it happened.`);
    add(c, 'transfer', 'Transfer in', `Matches row ${index.get(best.id)}: money moved between your accounts, not income.`);
  }
  for (const d of debits) {
    if (paired.has(d.id) || !isTransfer(d)) continue;
    add(d, 'transfer', 'Transfer', /card/i.test(d.desc) && !txns.some((t) => isCardAccount(t.account))
      ? 'A card bill payment. Count it only if the card purchases are not in this import.'
      : 'Moves money between accounts, so it is not spending.');
  }

  // Large one-offs: well above the usual size for the category, and a big share of spending.
  const counted = txns.filter((t) => t.dir === 'debit' && t.use !== 'skip' && t.amount > 0);
  const total = counted.reduce((s, t) => s + t.amount, 0);
  const byCat = {};
  for (const t of counted) (byCat[t.category] ??= []).push(t.amount);
  const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  for (const t of counted) {
    if (t.category === 'housing' || t.category === 'debt' || t.use === 'year') continue;
    const others = byCat[t.category].length > 2 ? median(byCat[t.category]) : 0;
    if (t.amount >= total * 0.08 && t.amount >= 2000 && (!others || t.amount >= others * 5)) {
      add(t, 'large', 'Large one-off', `${Math.round((t.amount / total) * 100)}% of the spending in this import. If it is yearly or rare, set "Counts as" to "Once a year" so it does not inflate the monthly figure.`);
    }
  }

  for (const t of txns) {
    if (t.amount === 0) add(t, 'zero', 'Zero amount', 'Nothing was charged; left out.');
    if (t.guess) add(t, 'guess', 'Check this row', 'Read from a line without column headings; check the amount and whether it is money in or out.');
    if (t.dir === 'debit' && t.use !== 'skip' && t.category === 'other' && /^(UNKNOWN|OTHER|)$/.test(t.srcCategory)) add(t, 'uncategorised', 'Uncategorised', 'Pick a category so the leak detector can judge it.');
  }
  return issues;
}

// Kinds that count towards "needs a look".
export const ATTENTION = new Set(['duplicate', 'transfer', 'zero', 'large', 'guess']);

/** Sets each new transaction's category and "counts as" (period, year, income or skip) from what was found. */
export function prepare(txns, existing = []) {
  const all = [...existing, ...txns.map((t) => ({ ...t, category: suggestCategory(t), use: t.dir === 'debit' ? 'period' : 'skip' }))];
  const issues = findIssues(all);
  const fresh = new Set(txns.map((t) => t.id));
  for (const t of all) {
    if (!fresh.has(t.id)) continue;
    const kinds = new Set((issues.get(t.id) || []).map((i) => i.kind));
    const exactCopy = (issues.get(t.id) || []).some((i) => i.kind === 'duplicate' && i.label === 'Duplicate');
    if (t.dir === 'credit') t.use = !exactCopy && !kinds.has('transfer') && (t.income === true || (t.income === null && INCOME.test(t.desc))) ? 'income' : 'skip';
    else if (exactCopy || kinds.has('zero') || t.expense === false) t.use = 'skip';
    else if (kinds.has('transfer') && !/Count it only if/.test(issues.get(t.id).find((i) => i.kind === 'transfer').detail)) t.use = 'skip';
  }
  return all;
}

/** Days the statement covers: the stated period (not past today), else first to last transaction. */
export function coveredDays(statement, today = new Date().toISOString().slice(0, 10)) {
  if (+statement.days > 0) return +statement.days;
  const dates = statement.txns.map((t) => t.date).sort();
  if (!dates.length) return 30;
  let from = dates[0], to = dates[dates.length - 1];
  for (const p of statement.periods || []) {
    if (p.from < from) from = p.from;
    const end = p.to > today ? (today >= p.from ? today : p.to) : p.to;
    if (end > to) to = end;
  }
  return Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1);
}

// Title case, keeping acronyms (PNB, HDFC, 1MG) as they are.
const title = (s) => String(s).split(' ').map((w) => (/\d/.test(w) || (/^[A-Z&]{2,5}$/.test(w) && !/[AEIOUY]/.test(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(' ');

/**
 * The counted transactions as monthly expense rows (one per merchant, small ones grouped per category),
 * plus the monthly income found and counts for the summary.
 */
export function summarize(statement, today) {
  const txns = statement?.txns || [];
  const days = coveredDays(statement || { txns }, today);
  // Whole months stay whole (a 31-day statement is one month), and a statement shorter than a month
  // counts as one: monthly bills in it are paid once, so scaling it up would multiply them.
  const months = Math.max(1, Math.round((days / 30.44) * 4) / 4);
  const counted = txns.filter((t) => t.dir === 'debit' && (t.use === 'period' || t.use === 'year') && t.amount > 0);
  const monthlyOf = (t) => (t.use === 'year' ? t.amount / 12 : t.amount / months);
  const groups = new Map();
  for (const t of counted) {
    const key = `${t.category}|${merchantKey(t.desc)}`;
    const g = groups.get(key) || { category: t.category, name: t.desc, monthly: 0, count: 0 };
    g.monthly += monthlyOf(t);
    g.count++;
    groups.set(key, g);
  }
  const total = [...groups.values()].reduce((s, g) => s + g.monthly, 0);
  // Merchants too small to list on their own are grouped per category (EMIs and rent do not set the bar).
  const flexible = [...groups.values()].filter((g) => g.category !== 'debt' && g.category !== 'housing').reduce((s, g) => s + g.monthly, 0);
  const rows = [];
  const small = {};
  for (const g of [...groups.values()].sort((a, b) => b.monthly - a.monthly)) {
    if (g.monthly < Math.max(200, flexible * 0.02) && rows.length >= 6) {
      const s = (small[g.category] ??= { monthly: 0, count: 0, names: [] });
      s.monthly += g.monthly; s.count += g.count; s.names.push(title(g.name));
    } else rows.push({ name: title(g.name) + (g.count > 1 ? ` (${g.count}×)` : ''), amount: Math.round(g.monthly), freq: 'monthly', category: g.category });
  }
  for (const [cat, s] of Object.entries(small)) {
    rows.push({ name: `${cat === 'other' ? 'Other' : `Other ${CATEGORIES[cat].label.toLowerCase()}`}: ${s.names.slice(0, 3).join(', ')}${s.names.length > 3 ? '…' : ''}${s.count > 1 ? ` (${s.count}×)` : ''}`, amount: Math.round(s.monthly), freq: 'monthly', category: cat });
  }
  const income = txns.filter((t) => t.dir === 'credit' && t.use === 'income').reduce((s, t) => s + t.amount, 0) / months;
  const issues = findIssues(txns);
  const attention = txns.filter((t) => (issues.get(t.id) || []).some((i) => ATTENTION.has(i.kind))).length;
  return {
    rows: rows.filter((r) => r.amount > 0),
    days,
    months,
    monthlySpend: Math.round(total),
    monthlyIncome: Math.round(income),
    total: txns.length,
    counted: counted.length,
    skipped: txns.filter((t) => t.use === 'skip').length,
    attention,
    issues,
  };
}

/** The tool state with the statement's monthly rows added after the user's own expenses. */
export function withStatement(s) {
  if (!s?.statement?.txns?.length) return s;
  return { ...s, expenses: [...(s.expenses || []).filter((e) => e.name || +e.amount), ...summarize(s.statement).rows] };
}
