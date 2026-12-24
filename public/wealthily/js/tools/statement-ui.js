// Statement import for the Spending Leak Detector: attach PDFs/CSVs or paste a link, then review
// every transaction (edit, re-categorise, count or leave out) with duplicates, transfers and
// anomalies flagged.
import { el, toast } from '../ui.js';
import { money } from '../format.js';
import { CATEGORIES } from '../engines/spending.js';
import { prepare, summarize, findIssues, ATTENTION, coveredDays } from '../engines/statement.js';
import { readFile, readStatement, fetchLink, linkName } from '../importer.js';

const CAT_OPTIONS = Object.entries(CATEGORIES).map(([k, c]) => [k, c.label]);
const USE_DEBIT = [['period', 'Spending'], ['year', 'Once a year'], ['skip', 'Left out']];
const USE_CREDIT = [['income', 'Income'], ['skip', 'Not income']];
const ISSUE_STYLE = {
  duplicate: ['serious', '⧉'], transfer: ['warning', '⇄'], large: ['warning', '▲'], zero: ['', '0'], guess: ['warning', '?'], uncategorised: ['', '•'],
};

const fmtDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const fmtShort = (d) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

function issueBadges(list = []) {
  return list.map((i) => {
    const [tone, icon] = ISSUE_STYLE[i.kind] || ['', '•'];
    return el('span', { class: `badge ${tone}`, title: i.detail }, [el('span', { 'aria-hidden': 'true' }, icon), ` ${i.label}`]);
  });
}

function opts(select, options, value) {
  select.replaceChildren(...options.map(([v, label]) => el('option', { value: v }, label)));
  select.value = value;
  return select;
}

/** Merges newly read transactions into the statement (checking them against what is already there). */
export function addToStatement(statement, read, source) {
  const cur = statement || { sources: [], periods: [], txns: [] };
  const n = (cur.sources.at(-1)?.n || 0) + 1;
  const txns = read.txns.map((t) => ({ ...t, id: `${n}-${t.id.split('-').pop()}` }));
  return {
    ...cur,
    sources: [...cur.sources, { n, name: source.name, kind: source.kind, count: txns.length }],
    periods: read.period ? [...cur.periods, read.period] : cur.periods,
    txns: prepare(txns, cur.txns),
  };
}

const askPassword = async (again) => window.prompt(again ? 'Wrong password. Try again:' : 'This PDF is password-protected. Enter its password (it stays on this device):');

/** The "Import a statement" block of the form. */
export function importPanel(s, set, rebuild) {
  const status = el('p', { class: 'import-status small', role: 'status', 'aria-live': 'polite' });
  const busy = (msg) => { status.textContent = msg; status.className = 'import-status small'; };
  const fail = (msg) => { status.textContent = msg; status.className = 'import-status small error'; };

  const take = async (label, work) => {
    busy(`Reading ${label}…`);
    try {
      const { read, source } = await work();
      set((cur) => ({ statement: addToStatement(cur.statement, read, source) }));
      toast(`Imported ${read.txns.length} transactions`);
      rebuild();
    } catch (e) {
      console.error(e);
      fail(e.message || 'Could not read that statement.');
    }
  };

  const fileInput = el('input', { type: 'file', accept: '.pdf,.csv,.tsv,.txt,application/pdf,text/csv,text/plain', multiple: true, class: 'sr-only', id: 'statement-file', onchange: async () => {
    for (const file of [...fileInput.files]) await take(file.name, async () => ({ read: await readFile(file, { askPassword }), source: { name: file.name, kind: 'file' } }));
    fileInput.value = '';
  } });
  const link = el('input', { type: 'url', inputmode: 'url', placeholder: 'https://… link to a PDF or CSV statement', 'aria-label': 'Statement link', autocomplete: 'off' });
  const fetchBtn = el('button', { type: 'submit', class: 'btn small' }, 'Fetch');
  const linkForm = el('form', { class: 'link-row', onsubmit: async (e) => {
    e.preventDefault();
    if (!link.value.trim()) return link.focus();
    fetchBtn.disabled = true;
    await take('the link', async () => {
      const bytes = await fetchLink(link.value);
      return { read: await readStatement(bytes, { name: linkName(link.value), askPassword }), source: { name: linkName(link.value), kind: 'link' } };
    });
    fetchBtn.disabled = false;
  } }, [link, fetchBtn]);

  const drop = el('div', { class: 'dropzone' }, [
    fileInput,
    el('label', { for: 'statement-file', class: 'btn small ghost' }, 'Attach PDF or CSV'),
    el('span', { class: 'muted small' }, 'or drop files here'),
  ]);
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', async (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    for (const file of [...e.dataTransfer.files]) await take(file.name, async () => ({ read: await readFile(file, { askPassword }), source: { name: file.name, kind: 'file' } }));
  });

  const children = [
    el('span', { class: 'label' }, 'Import a statement'),
    el('p', { class: 'muted small' }, 'A PDF or CSV from your bank, card or an expense app such as Axio, or a link to one. Files are read on this device; links the browser cannot open itself are fetched through techswitch.in, which keeps nothing.'),
    drop,
    linkForm,
    status,
  ];

  const st = s.statement;
  if (st?.txns?.length) {
    const sum = summarize(st);
    const dates = st.txns.map((t) => t.date).sort();
    children.push(el('div', { class: 'statement-summary' }, [
      el('p', {}, [el('strong', {}, `${st.txns.length} transactions`), ` · ${fmtDate(dates[0])} – ${fmtDate(dates[dates.length - 1])}`, el('br'), el('span', { class: 'muted small' }, st.sources.map((x) => x.name).join(', '))]),
      el('p', { class: 'small' }, [`${money(sum.monthlySpend)}/mo of spending from ${sum.counted} transactions · ${sum.skipped} left out`]),
      sum.attention ? el('p', { class: 'small' }, el('span', { class: 'badge warning' }, [el('span', { 'aria-hidden': 'true' }, '▲'), ` ${sum.attention} need a look`])) : null,
      el('div', { class: 'btn-row' }, [
        el('button', { type: 'button', class: 'btn small', onclick: () => openReview(set, rebuild) }, 'Review and edit'),
        el('button', { type: 'button', class: 'btn small ghost', onclick: () => {
          if (!window.confirm('Remove the imported statement? Your own expenses stay.')) return;
          set({ statement: null });
          rebuild();
        } }, 'Remove statement'),
      ]),
      sum.monthlyIncome && Math.abs(sum.monthlyIncome - (+s.income || 0)) > 1 ? el('p', { class: 'small' }, [
        `Income in the statement: ${money(sum.monthlyIncome)}/mo. `,
        el('button', { type: 'button', class: 'linklike', onclick: () => { set({ income: sum.monthlyIncome }); rebuild(); toast('Monthly income updated'); } }, 'Use it as monthly income'),
      ]) : null,
    ]));
  }
  return el('div', { class: 'field import' }, children);
}

/** Full-screen review of every imported transaction. Edits save as you go. */
export function openReview(set, rebuild) {
  let st;
  set((cur) => { st = cur.statement; return {}; });
  if (!st?.txns?.length) return;
  let filter = 'attention';
  let query = '';
  const rows = new Map(); // id → { tr, issuesCell, useSel, catSel }

  const save = () => set(() => ({ statement: { ...st, txns: st.txns.map((t) => ({ ...t })) } }));
  const tbody = el('tbody');
  const counts = el('div', { class: 'review-filters', role: 'group', 'aria-label': 'Show' });
  const footer = el('p', { class: 'review-total' });
  const daysInput = el('input', { type: 'number', min: 1, step: 1, class: 'days', 'aria-label': 'Days the statement covers' });

  const refresh = () => {
    const issues = findIssues(st.txns);
    const needs = (t) => (issues.get(t.id) || []).some((i) => ATTENTION.has(i.kind));
    for (const t of st.txns) {
      const r = rows.get(t.id);
      if (!r) continue;
      r.issuesCell.replaceChildren(...issueBadges(issues.get(t.id)));
      r.tr.classList.toggle('skipped', t.use === 'skip');
      r.tr.classList.toggle('flagged', needs(t));
    }
    const c = {
      attention: st.txns.filter(needs).length,
      counted: st.txns.filter((t) => t.dir === 'debit' && t.use !== 'skip').length,
      skipped: st.txns.filter((t) => t.use === 'skip').length,
      income: st.txns.filter((t) => t.dir === 'credit').length,
      all: st.txns.length,
    };
    counts.replaceChildren(...[['attention', 'Needs a look'], ['counted', 'Spending'], ['skipped', 'Left out'], ['income', 'Money in'], ['all', 'All']].map(([k, label]) =>
      el('button', { type: 'button', class: `chip${filter === k ? ' on' : ''}`, 'aria-pressed': String(filter === k), onclick: () => { filter = k; draw(); } }, `${label} (${c[k]})`)));
    const sum = summarize(st);
    daysInput.value = coveredDays(st);
    footer.replaceChildren(
      el('span', {}, [el('strong', {}, `${money(sum.monthlySpend)}/mo`), ` spending from ${sum.counted} transactions`]),
      sum.monthlyIncome ? el('span', {}, ` · income ${money(sum.monthlyIncome)}/mo`) : null,
      el('label', { class: 'days-label' }, [' · covers ', daysInput, ' days']),
    );
    return { issues, needs };
  };

  const rowFor = (t, i) => {
    const desc = el('input', { type: 'text', value: t.desc, 'aria-label': `Description, row ${i}`, onchange: () => { t.desc = desc.value.trim() || t.desc; save(); refresh(); } });
    const amount = el('input', { type: 'text', inputmode: 'decimal', value: String(t.amount), class: 'num', 'aria-label': `Amount, row ${i}`, onchange: () => {
      const v = Number(String(amount.value).replace(/[^\d.]/g, ''));
      if (Number.isFinite(v)) t.amount = Math.round(v * 100) / 100;
      amount.value = String(t.amount);
      save(); refresh();
    } });
    const dir = el('select', { 'aria-label': `Money in or out, row ${i}`, onchange: () => { t.dir = dir.value; t.use = t.dir === 'credit' ? 'skip' : 'period'; opts(useSel, t.dir === 'credit' ? USE_CREDIT : USE_DEBIT, t.use); catSel.disabled = t.dir === 'credit'; save(); refresh(); } });
    opts(dir, [['debit', 'Out'], ['credit', 'In']], t.dir);
    const catSel = el('select', { 'aria-label': `Category, row ${i}`, disabled: t.dir === 'credit', onchange: () => { t.category = catSel.value; save(); refresh(); } });
    opts(catSel, CAT_OPTIONS, t.category || 'other');
    const useSel = el('select', { 'aria-label': `Counts as, row ${i}`, onchange: () => { t.use = useSel.value; save(); refresh(); } });
    opts(useSel, t.dir === 'credit' ? USE_CREDIT : USE_DEBIT, t.use);
    const issuesCell = el('td', { class: 'issues' });
    const meta = [t.account, t.srcCategory && t.srcCategory !== 'UNKNOWN' ? t.srcCategory.toLowerCase() : '', t.tags, t.note].filter(Boolean).join(' · ');
    const tr = el('tr', {}, [
      el('td', { class: 'idx muted' }, String(i)),
      el('td', { class: 'when' }, [fmtShort(t.date), t.time ? el('span', { class: 'muted small' }, ` ${t.time}`) : null]),
      el('td', { class: 'what' }, [desc, meta ? el('div', { class: 'muted small' }, meta) : null]),
      el('td', { class: 'amt' }, amount),
      el('td', { class: 'dir' }, dir),
      el('td', { class: 'cat' }, catSel),
      el('td', { class: 'use' }, useSel),
      issuesCell,
    ]);
    rows.set(t.id, { tr, issuesCell });
    return tr;
  };

  const draw = () => {
    rows.clear();
    const { needs } = refresh();
    const q = query.toLowerCase();
    const list = st.txns.map((t, i) => [t, i + 1]).filter(([t]) => {
      if (q && !`${t.desc} ${t.account} ${t.srcCategory} ${t.note}`.toLowerCase().includes(q)) return false;
      if (filter === 'attention') return needs(t);
      if (filter === 'counted') return t.dir === 'debit' && t.use !== 'skip';
      if (filter === 'skipped') return t.use === 'skip';
      if (filter === 'income') return t.dir === 'credit';
      return true;
    });
    tbody.replaceChildren(...(list.length ? list.map(([t, i]) => rowFor(t, i)) : [el('tr', {}, el('td', { colspan: 8, class: 'empty' }, filter === 'attention' ? 'Nothing needs a look. Everything was read cleanly.' : 'No transactions here.'))]));
    refresh();
  };

  daysInput.addEventListener('change', () => {
    const v = Math.round(+daysInput.value);
    st.days = v > 0 ? v : undefined;
    save(); refresh();
  });

  const search = el('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search transactions', oninput: () => { query = search.value; draw(); } });
  const dialog = el('dialog', { class: 'review', 'aria-labelledby': 'review-title' }, [
    el('header', { class: 'review-head' }, [
      el('div', {}, [
        el('h2', { id: 'review-title' }, 'Review imported transactions'),
        el('p', { class: 'muted small' }, 'Fix anything that was read wrongly. “Left out” rows are not counted; duplicates, transfers between your own accounts and card bill payments start out left out. Changes save as you go.'),
      ]),
      el('button', { type: 'button', class: 'btn small', onclick: () => dialog.close() }, 'Done'),
    ]),
    el('div', { class: 'review-tools' }, [counts, search]),
    el('div', { class: 'review-scroll' }, el('table', { class: 'review-table' }, [
      el('thead', {}, el('tr', {}, ['#', 'Date', 'Description', 'Amount', 'In / out', 'Category', 'Counts as', 'Check'].map((h) => el('th', { scope: 'col' }, h)))),
      tbody,
    ])),
    el('footer', { class: 'review-foot' }, footer),
  ]);
  dialog.addEventListener('close', () => { dialog.remove(); rebuild(); });
  document.body.append(dialog);
  draw();
  if (!st.txns.some((t) => rows.has(t.id))) { filter = 'all'; draw(); }
  dialog.showModal();
}

/** A card for the results column: what the import found and changed. */
export function statementNote(st, set, rebuild) {
  if (!st?.txns?.length) return null;
  const issues = findIssues(st.txns);
  const by = (kind) => st.txns.filter((t) => (issues.get(t.id) || []).some((i) => i.kind === kind));
  const dups = by('duplicate'), transfers = by('transfer').filter((t) => t.dir === 'debit'), large = by('large');
  const parts = [];
  if (dups.length) parts.push(`${dups.length} duplicate${dups.length > 1 ? 's' : ''}${dups.some((t) => t.use === 'skip') ? ' left out' : ''}`);
  if (transfers.length) parts.push(`${transfers.length} transfer${transfers.length > 1 ? 's' : ''} or card bill payment${transfers.length > 1 ? 's' : ''} not counted as spending`);
  if (large.length) parts.push(`${large.length} large one-off${large.length > 1 ? 's' : ''} to check (${large.slice(0, 2).map((t) => `${t.desc} ${money(t.amount)}`).join(', ')})`);
  return el('p', { class: 'callout' }, [
    el('strong', {}, 'From your statement: '),
    parts.length ? `${parts.join('; ')}. ` : 'no duplicates or transfers found. ',
    el('button', { type: 'button', class: 'linklike', onclick: () => openReview(set, rebuild) }, 'Review and edit'),
  ]);
}
