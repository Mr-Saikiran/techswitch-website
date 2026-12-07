import { el, field, select, card, copyText, download, toast, debounce } from './ui.js';
import { CURRENCIES, setCurrency } from './format.js';
import * as store from './store.js';
import { PROMPTS } from './prompts.js';
import { render as renderMarkdown } from './markdown.js';
import { ask, MODELS, EFFORTS } from './ai.js';
import { initNative, setBarStyle } from './native.js';
import income from './tools/income.js';
import debt from './tools/debt.js';
import spending from './tools/spending.js';
import salary from './tools/salary.js';
import savings from './tools/savings.js';
import hustle from './tools/hustle.js';

const TOOLS = [income, debt, spending, salary, savings, hustle];
const byId = Object.fromEntries(TOOLS.map((t) => [t.id, t]));
const main = document.getElementById('main');
const nav = document.getElementById('tool-nav');
let current = null; // aborts a running Claude request when leaving a page

setCurrency(store.settings().currency);
initNative();

// ---------- theme ----------
// Light and dark share techswitch.in's "mode" setting; dark cyan is FinAdvizor's own (stored as a dark mode too).
const THEMES = [['system', 'Match my device'], ['light', 'Light'], ['dark', 'Dark'], ['cyan', 'Dark cyan']];
const THEME_KEY = 'finadvizor:theme';
const themeBtn = document.getElementById('theme-toggle');
const themeColor = document.querySelector('meta[name="theme-color"]');
function currentTheme() {
  try {
    if (localStorage.getItem(THEME_KEY) === 'cyan') return 'cyan';
    const m = localStorage.getItem('mode');
    return m === 'dark' || m === 'light' ? m : 'system';
  } catch { return 'system'; }
}
function applyTheme(theme) {
  const d = document.documentElement;
  try {
    localStorage.setItem(THEME_KEY, theme);
    if (theme === 'system') localStorage.removeItem('mode');
    else localStorage.setItem('mode', theme === 'light' ? 'light' : 'dark');
  } catch {}
  if (theme === 'cyan') d.dataset.theme = 'cyan'; else delete d.dataset.theme;
  if (theme === 'system') delete d.dataset.mode; else d.dataset.mode = theme === 'light' ? 'light' : 'dark';
  const dark = theme === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : theme !== 'light';
  themeColor?.setAttribute('content', theme === 'cyan' ? '#04181c' : dark ? '#0d110f' : '#0f3d2e');
  const next = nextTheme(theme, dark);
  const label = Object.fromEntries(THEMES)[next];
  themeBtn.setAttribute('aria-label', `Theme: ${theme === 'system' ? (dark ? 'dark' : 'light') : Object.fromEntries(THEMES)[theme]}. Switch to ${label}`);
  themeBtn.title = `Switch to ${label.toLowerCase()}`;
  themeBtn.dataset.theme = theme;
  setBarStyle(dark);
}
// The button cycles light → dark → dark cyan → light.
const nextTheme = (theme, dark) => (theme === 'cyan' ? 'light' : theme === 'dark' || (theme === 'system' && dark) ? 'cyan' : 'dark');
applyTheme(currentTheme());
themeBtn.addEventListener('click', () => {
  const t = themeBtn.dataset.theme;
  const dark = t === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : t !== 'light';
  applyTheme(nextTheme(t, dark));
});

// ---------- navigation ----------
nav.replaceChildren(...TOOLS.map((t) => el('a', { href: `#/${t.id}`, 'data-id': t.id }, [el('span', { class: 'n' }, String(t.n)), el('span', {}, t.title)])));

function route() {
  current?.abort();
  current = null;
  const id = location.hash.replace(/^#\/?/, '').split('?')[0];
  for (const a of document.querySelectorAll('[data-id]')) a.toggleAttribute('aria-current', a.dataset.id === id);
  for (const a of document.querySelectorAll('[data-route]')) a.toggleAttribute('aria-current', a.dataset.route === id);
  if (byId[id]) showTool(byId[id]);
  else if (id === 'settings') showSettings();
  else showHome();
  window.scrollTo({ top: 0 });
  main.focus({ preventScroll: true });
}
window.addEventListener('hashchange', route);

// ---------- home ----------
function showHome() {
  document.title = 'FinAdvizor: six money tools, with Claude when you want a second opinion';
  main.replaceChildren(
    el('section', { class: 'hero' }, [
      el('p', { class: 'eyebrow' }, 'FinAdvizor'),
      el('h1', {}, 'Your money, worked out.'),
      el('p', { class: 'lede' }, 'Six tools for income, debt, spending, salary, savings and side hustles. Each one does the maths in your browser, then lets Claude give you a deeper, personalised plan.'),
      el('div', { class: 'btn-row' }, [el('a', { class: 'btn', href: '#/spending' }, 'Find spending leaks'), el('a', { class: 'btn ghost', href: '#/debt' }, 'Plan my debt payoff')]),
    ]),
    el('div', { class: 'tool-grid' }, TOOLS.map((t) => el('a', { class: 'tool-card', href: `#/${t.id}` }, [
      el('span', { class: 'n' }, String(t.n)),
      el('h2', {}, t.title),
      el('p', { class: 'tagline' }, t.tagline),
      el('p', { class: 'muted small' }, t.summary),
    ]))),
    el('section', { class: 'how' }, [
      el('h2', {}, 'How it works'),
      el('ol', { class: 'how-steps' }, [
        el('li', {}, [el('strong', {}, 'Fill in your numbers. '), 'Each tool starts with example data so you can see what it does; replace it with yours.']),
        el('li', {}, [el('strong', {}, 'Get instant results. '), 'Payoff schedules, leak rankings, scripts and simulations are calculated on your device, with no sign-up.']),
        el('li', {}, [el('strong', {}, 'Ask Claude for more. '), 'Each tool builds the expert prompt for you. Run it here with your own Anthropic API key, or copy it into Claude.ai.']),
      ]),
      el('p', { class: 'muted small' }, 'Your data stays in this browser. It is only sent to Anthropic when you run a Claude analysis with your own key. FinAdvizor is for education and planning, not licensed financial advice.'),
    ]),
  );
}

// ---------- tool page ----------
function showTool(tool) {
  document.title = `${tool.title} · FinAdvizor`;
  let state = store.getTool(tool.id) ?? tool.example();
  const isExample = () => !store.getTool(tool.id);
  const formHost = el('div');
  const resultsHost = el('div', { class: 'results', 'aria-live': 'polite' });
  const claudeHost = el('div');
  const banner = el('p', { class: 'callout example-banner', hidden: !isExample() }, [el('strong', {}, 'Example data. '), 'Replace it with your own numbers; everything updates as you type and is saved in this browser.']);

  const renderResults = () => {
    try {
      resultsHost.replaceChildren(tool.results(state, set));
    } catch (e) {
      console.error(e);
      resultsHost.replaceChildren(el('p', { class: 'callout serious' }, 'Something went wrong with these numbers. Check the inputs for typos.'));
    }
    claudePanel.update();
  };
  const rerender = debounce(renderResults, 180);
  function set(patch) {
    const p = typeof patch === 'function' ? patch(state) : patch;
    state = { ...state, ...p };
    store.saveTool(tool.id, state);
    banner.hidden = true;
    rerender();
  }
  const rebuildForm = () => formHost.replaceChildren(tool.form(state, set, rebuildForm));

  const claudePanel = makeClaudePanel(tool, () => state);
  claudeHost.append(claudePanel.node);

  main.replaceChildren(
    el('header', { class: 'tool-head' }, [
      el('p', { class: 'eyebrow' }, `Tool ${tool.n} of 6`),
      el('h1', {}, tool.title),
      el('p', { class: 'lede' }, tool.tagline),
    ]),
    banner,
    el('div', { class: 'tool-layout' }, [
      el('section', { class: 'inputs card', 'aria-labelledby': `${tool.id}-in` }, [
        el('div', { class: 'row-between' }, [
          el('h2', { id: `${tool.id}-in` }, 'Your details'),
          el('div', { class: 'btn-row' }, [
            el('button', { type: 'button', class: 'btn ghost small', onclick: () => { state = tool.example(); store.saveTool(tool.id, state); rebuildForm(); renderResults(); toast('Example loaded'); } }, 'Example'),
            el('button', { type: 'button', class: 'btn ghost small', onclick: () => { state = tool.blank(); store.saveTool(tool.id, state); banner.hidden = true; rebuildForm(); renderResults(); } }, 'Clear'),
          ]),
        ]),
        formHost,
      ]),
      el('div', { class: 'outputs' }, [el('h2', { class: 'sr-only' }, 'Results'), resultsHost, claudeHost]),
    ]),
  );
  rebuildForm();
  renderResults();
}

// ---------- Claude panel ----------
function makeClaudePanel(tool, getState) {
  const promptPre = el('pre', { class: 'prompt' });
  const output = el('div', { class: 'answer prose' });
  const meta = el('p', { class: 'muted small answer-meta' });
  const stale = el('p', { class: 'callout warning small', hidden: true }, 'Your inputs have changed since this answer. Run it again for an updated plan.');
  const runBtn = el('button', { type: 'button', class: 'btn' }, 'Run with Claude');
  const stopBtn = el('button', { type: 'button', class: 'btn ghost', hidden: true }, 'Stop');
  const copyAnswerBtn = el('button', { type: 'button', class: 'btn ghost small', hidden: true }, 'Copy answer');
  const dlBtn = el('button', { type: 'button', class: 'btn ghost small', hidden: true }, 'Download');
  const keyNote = el('p', { class: 'small muted' });
  let prompt = '';
  let answerText = '';

  const claudeUrl = () => `https://claude.ai/new?q=${encodeURIComponent(prompt)}`;
  const openLink = el('a', { class: 'btn ghost', target: '_blank', rel: 'noopener noreferrer', href: '#' }, 'Open in Claude.ai ↗');

  const showAnswer = (saved) => {
    answerText = saved?.text || '';
    output.innerHTML = answerText ? renderMarkdown(answerText) : '';
    meta.textContent = saved ? `${MODELS.find((m) => m.id === saved.model)?.name || saved.model} · ${new Date(saved.at).toLocaleString()}` : '';
    copyAnswerBtn.hidden = dlBtn.hidden = !answerText;
    stale.hidden = !saved || saved.prompt === prompt;
  };

  const update = () => {
    prompt = PROMPTS[tool.id](getState());
    promptPre.textContent = prompt;
    openLink.href = claudeUrl();
    const hasKey = !!store.apiKey();
    keyNote.replaceChildren(...(hasKey
      ? [`Uses your API key with ${MODELS.find((m) => m.id === store.settings().model)?.name}. `, el('a', { href: '#/settings' }, 'Change')]
      : ['To run it here, ', el('a', { href: '#/settings' }, 'add your Anthropic API key'), '. Or copy the prompt into Claude.ai, no key needed.']));
    const saved = store.getAnswer(tool.id);
    if (!runBtn.disabled) stale.hidden = !saved || saved.prompt === prompt;
  };

  runBtn.addEventListener('click', async () => {
    const key = store.apiKey();
    if (!key) { location.hash = '#/settings'; toast('Add your API key first'); return; }
    const { model, effort } = store.settings();
    const controller = new AbortController();
    current = controller;
    runBtn.disabled = true;
    runBtn.textContent = 'Thinking…';
    stopBtn.hidden = false;
    stale.hidden = true;
    output.innerHTML = '<p class="muted pulse">Claude is analysing your numbers. Long plans can take a minute or two.</p>';
    meta.textContent = '';
    copyAnswerBtn.hidden = dlBtn.hidden = true;
    const sentPrompt = prompt;
    let frame = 0;
    try {
      const res = await ask({
        apiKey: key, model, effort, prompt: sentPrompt, signal: controller.signal,
        onText: (t) => {
          answerText = t;
          if (!frame) frame = requestAnimationFrame(() => { frame = 0; output.innerHTML = renderMarkdown(answerText); });
        },
      });
      const saved = { text: res.text, model: res.model, at: Date.now(), prompt: sentPrompt };
      store.saveAnswer(tool.id, saved);
      cancelAnimationFrame(frame);
      showAnswer(saved);
      if (res.stopReason === 'max_tokens') output.append(el('p', { class: 'callout warning small' }, 'The answer hit the length limit. Ask a narrower question in Claude.ai to continue.'));
    } catch (e) {
      cancelAnimationFrame(frame);
      if (e.aborted && answerText) {
        output.innerHTML = renderMarkdown(answerText);
        output.append(el('p', { class: 'muted small' }, 'Stopped.'));
      } else {
        output.replaceChildren(el('p', { class: 'callout serious', role: 'alert' }, e.message || 'Something went wrong.'));
      }
    } finally {
      if (current === controller) current = null;
      runBtn.disabled = false;
      runBtn.textContent = 'Run again';
      stopBtn.hidden = true;
    }
  });
  stopBtn.addEventListener('click', () => current?.abort());
  copyAnswerBtn.addEventListener('click', () => copyText(answerText, 'Answer copied'));
  dlBtn.addEventListener('click', () => download(`finadvizor-${tool.id}.md`, answerText, 'text/markdown'));

  const node = card('Get a personalised plan from Claude', [
    el('p', { class: 'muted' }, 'FinAdvizor turns your details into an expert prompt. Claude adds judgement the calculator can’t: your trade-offs, your country’s options, and a plan in plain words.'),
    el('details', { class: 'prompt-box' }, [el('summary', {}, 'See the prompt'), promptPre]),
    el('div', { class: 'btn-row' }, [runBtn, stopBtn, el('button', { type: 'button', class: 'btn ghost', onclick: () => copyText(prompt, 'Prompt copied') }, 'Copy prompt'), openLink]),
    keyNote,
    stale,
    output,
    el('div', { class: 'row-between' }, [meta, el('div', { class: 'btn-row' }, [copyAnswerBtn, dlBtn])]),
  ], { class: 'claude' });

  update();
  showAnswer(store.getAnswer(tool.id));
  return { node, update };
}

// ---------- settings ----------
function showSettings() {
  document.title = 'Settings · FinAdvizor';
  const s = store.settings();
  const keyInput = el('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'sk-ant-…', value: store.apiKey() });
  const remember = el('input', { type: 'checkbox', checked: s.rememberKey, id: 'remember-key' });
  const show = el('button', { type: 'button', class: 'btn ghost small', onclick: () => { keyInput.type = keyInput.type === 'password' ? 'text' : 'password'; show.textContent = keyInput.type === 'password' ? 'Show' : 'Hide'; } }, 'Show');
  const saveKey = () => { store.setApiKey(keyInput.value.trim(), remember.checked); store.saveSettings({ rememberKey: remember.checked }); };
  keyInput.addEventListener('change', () => { saveKey(); toast(keyInput.value ? 'Key saved' : 'Key removed'); });
  remember.addEventListener('change', saveKey);
  const fileInput = el('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async () => {
    try { store.importAll(await fileInput.files[0].text()); setCurrency(store.settings().currency); toast('Backup restored'); showSettings(); }
    catch (e) { toast(e.message || 'Could not read that file'); }
  } });

  main.replaceChildren(
    el('header', { class: 'tool-head' }, [el('h1', {}, 'Settings'), el('p', { class: 'lede' }, 'Currency, Claude and your data.')]),
    el('div', { class: 'settings-grid' }, [
      card('Appearance', [
        field('Theme', select(currentTheme(), THEMES, (v) => { applyTheme(v); toast(`Theme: ${Object.fromEntries(THEMES)[v]}`); })),
        el('p', { class: 'muted small' }, 'The moon button in the top bar also switches between light, dark and dark cyan.'),
      ]),
      card('Currency', [
        field('Show amounts in', select(s.currency, Object.entries(CURRENCIES).map(([k, c]) => [k, c.label]), (v) => { store.saveSettings({ currency: v }); setCurrency(v); toast(`Currency set to ${v}`); })),
        el('p', { class: 'muted small' }, 'Amounts are not converted; this changes the symbol, number format and country-specific account suggestions. You can type “1.5L”, “2cr” or “12k” in any amount box.'),
      ]),
      card('Claude', [
        field('Anthropic API key', el('div', { class: 'key-row' }, [keyInput, show])),
        el('label', { class: 'check-row', for: 'remember-key' }, [remember, ' Remember the key on this device (otherwise it’s forgotten when you close the tab)']),
        el('p', { class: 'muted small' }, ['Get a key at ', el('a', { href: 'https://console.anthropic.com/settings/keys', target: '_blank', rel: 'noopener noreferrer' }, 'console.anthropic.com'), '. Usage is billed to your Anthropic account. The key is stored only in this browser and sent only to api.anthropic.com. Use a key with a spending limit, and remove it on a shared computer.']),
        el('div', { class: 'grid-2' }, [
          field('Model', select(s.model, MODELS.map((m) => [m.id, `${m.name} · ${m.note}`]), (v) => store.saveSettings({ model: v }))),
          field('Effort', select(s.effort, EFFORTS.map((e) => [e, e[0].toUpperCase() + e.slice(1) + (e === 'medium' ? ' (default)' : e === 'high' ? ' · slower, more thorough' : ' · fastest')]), (v) => store.saveSettings({ effort: v }))),
        ]),
      ]),
      card('Your data', [
        el('p', { class: 'muted small' }, 'Everything you enter is saved in this browser’s local storage. Nothing goes to a FinAdvizor server; there isn’t one.'),
        el('div', { class: 'btn-row' }, [
          el('button', { type: 'button', class: 'btn ghost', onclick: () => download(`finadvizor-backup-${new Date().toISOString().slice(0, 10)}.json`, store.exportAll(), 'application/json') }, 'Export backup'),
          el('button', { type: 'button', class: 'btn ghost', onclick: () => fileInput.click() }, 'Import backup'),
          fileInput,
          el('button', { type: 'button', class: 'btn danger', onclick: () => { if (confirm('Erase all FinAdvizor data and your API key from this browser?')) { store.eraseAll(); setCurrency('INR'); toast('All data erased'); showSettings(); } } }, 'Erase everything'),
        ]),
        el('p', { class: 'muted small' }, 'The backup file does not include your API key.'),
      ]),
    ]),
  );
}

route();
