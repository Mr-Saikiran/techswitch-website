// DOM helpers and form controls shared by the tools.
import { num, money } from './format.js';
import { shareFile } from './native.js';

export function el(tag, attrs = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'value') n.value = v;
    else if (k === 'checked') n.checked = !!v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(children)) if (c != null && c !== false) n.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return n;
}

let uid = 0;
const nextId = (p = 'f') => `${p}${++uid}`;

export function field(label, control, hint) {
  const target = control.input || control;
  const id = target.id || (target.id = nextId());
  if (hint) target.setAttribute('aria-describedby', `${id}-hint`);
  target.removeAttribute('aria-label');
  return el('div', { class: 'field' }, [el('label', { for: id }, label), control, hint ? el('p', { class: 'hint', id: `${id}-hint` }, hint) : null]);
}

/** A text box that accepts "12,000", "12k", "1.2L" or "2cr" and reports the parsed number. */
export function moneyInput(value, onChange, { placeholder = '0', label = 'Amount' } = {}) {
  const input = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder, value: value ? String(value) : '', 'aria-label': label });
  const echo = el('span', { class: 'echo', 'aria-live': 'polite' });
  const update = () => {
    const raw = input.value.trim();
    const n = num(raw);
    echo.textContent = raw && /[a-z]/i.test(raw) && n ? `= ${money(n)}` : '';
    input.setAttribute('aria-invalid', raw && !n && raw !== '0' ? 'true' : 'false');
    onChange(n, raw);
  };
  input.addEventListener('input', update);
  queueMicrotask(() => { if (input.value) echo.textContent = /[a-z]/i.test(input.value) ? `= ${money(num(input.value))}` : ''; });
  const wrap = el('div', { class: 'money-input' }, [input, echo]);
  wrap.input = input;
  return wrap;
}

export function numberInput(value, onChange, { min = 0, max, step = 'any', placeholder = '', label } = {}) {
  const input = el('input', { type: 'number', inputmode: 'decimal', min, max, step, placeholder, value: value ?? '', 'aria-label': label });
  input.addEventListener('input', () => onChange(input.value === '' ? '' : +input.value));
  return input;
}

export function textInput(value, onChange, { placeholder = '', label, multiline = false, rows = 3 } = {}) {
  const input = multiline
    ? el('textarea', { rows, placeholder, 'aria-label': label }, [])
    : el('input', { type: 'text', placeholder, autocomplete: 'off', 'aria-label': label });
  input.value = value ?? '';
  input.addEventListener('input', () => onChange(input.value));
  return input;
}

export function select(value, options, onChange, { label } = {}) {
  const s = el('select', { 'aria-label': label }, options.map(([v, t]) => el('option', { value: v }, t)));
  s.value = value ?? '';
  if (s.selectedIndex < 0) s.selectedIndex = 0;
  s.addEventListener('change', () => onChange(s.value));
  return s;
}

/**
 * An editable list of rows. columns: [{ key, label, type: 'text'|'money'|'number'|'select', options, placeholder }]
 * Calls onChange(rows) after every edit.
 */
export function rowsEditor({ columns, rows, onChange, addLabel = 'Add row', blank, caption }) {
  const data = rows.map((r) => ({ ...r }));
  const body = el('tbody');
  const emit = () => onChange(data.map((r) => ({ ...r })));

  const renderRows = () => {
    body.replaceChildren(
      ...data.map((row, idx) =>
        el('tr', {}, [
          ...columns.map((c) => {
            let ctl;
            const label = `${c.label}, row ${idx + 1}`;
            if (c.type === 'money') ctl = moneyInput(row[c.key], (n, raw) => { row[c.key] = n; row[`${c.key}Raw`] = raw; emit(); }, { placeholder: c.placeholder || '0', label });
            else if (c.type === 'number') ctl = numberInput(row[c.key], (v) => { row[c.key] = v; emit(); }, { placeholder: c.placeholder, label, step: c.step || 'any' });
            else if (c.type === 'select') ctl = select(row[c.key], c.options, (v) => { row[c.key] = v; emit(); }, { label });
            else ctl = textInput(row[c.key], (v) => { row[c.key] = v; emit(); }, { placeholder: c.placeholder, label });
            if (c.type === 'money' && row[`${c.key}Raw`]) ctl.input.value = row[`${c.key}Raw`];
            return el('td', { 'data-label': c.label, class: c.type === 'money' || c.type === 'number' ? 'num' : '' }, ctl);
          }),
          el('td', { class: 'row-actions' }, el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove row ${idx + 1}`, title: 'Remove', onclick: () => { data.splice(idx, 1); renderRows(); emit(); } }, '×')),
        ]),
      ),
    );
  };
  renderRows();
  return el('div', { class: 'rows-editor' }, [
    el('div', { class: 'table-wrap' }, el('table', { class: `editor cols-${columns.length}` }, [
      caption ? el('caption', { class: 'sr-only' }, caption) : null,
      el('thead', {}, el('tr', {}, [...columns.map((c) => el('th', { scope: 'col', class: c.type === 'money' || c.type === 'number' ? 'num' : '' }, c.label)), el('th', {}, el('span', { class: 'sr-only' }, 'Remove'))])),
      body,
    ])),
    el('button', { type: 'button', class: 'btn ghost small', onclick: () => { data.push({ ...blank() }); renderRows(); emit(); body.querySelector('tr:last-child input, tr:last-child select')?.focus(); } }, `+ ${addLabel}`),
  ]);
}

export const card = (title, children, extra = {}) => el('section', { class: `card ${extra.class || ''}`.trim(), ...(extra.id ? { id: extra.id } : {}) }, [title ? el('h3', {}, title) : null, ...[].concat(children)]);

export const stat = (label, value, sub, tone) => el('div', { class: `stat ${tone || ''}`.trim() }, [el('div', { class: 'stat-label' }, label), el('div', { class: 'stat-value' }, value), sub ? el('div', { class: 'stat-sub' }, sub) : null]);

const LEVEL_ICON = { 3: '▲', 2: '◆', 1: '▽' };
/** A level badge (1 low – 3 high). `goodWhenHigh` decides the colour direction. Always text + icon, never colour alone. */
export function levelBadge(level, text, { goodWhenHigh = true } = {}) {
  const tone = level === 2 ? 'warning' : (level === 3) === goodWhenHigh ? 'good' : 'serious';
  return el('span', { class: `badge ${tone}` }, [el('span', { 'aria-hidden': 'true' }, LEVEL_ICON[level] || ''), ` ${text}`]);
}

export function scoreBar(score, max = 5) {
  return el('span', { class: 'scorebar', role: 'img', 'aria-label': `${score} out of ${max}` }, [el('span', { style: `width:${(score / max) * 100}%` })]);
}

let toastTimer;
export function toast(message) {
  let t = document.getElementById('toast');
  if (!t) document.body.append((t = el('div', { id: 'toast', role: 'status', 'aria-live': 'polite' })));
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

export async function copyText(text, message = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = el('textarea', { style: 'position:fixed;opacity:0' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast(message);
}

// In the phone apps a web view cannot save a blob link, so the file goes to the share sheet.
export async function download(filename, text, type = 'text/plain') {
  try { if (await shareFile(filename, text)) return; } catch { toast('Could not save the file'); return; }
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: filename });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
}

export const debounce = (fn, ms = 200) => {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
};
