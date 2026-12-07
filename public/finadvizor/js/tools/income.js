import { el, field, moneyInput, numberInput, textInput, rowsEditor, card, stat, scoreBar } from '../ui.js';
import { money, pct } from '../format.js';
import { analyze } from '../engines/income.js';

const blankSource = () => ({ name: '', monthly: 0 });
const tti = ([a, b]) => (a === 0 ? `Within ${b} month${b > 1 ? 's' : ''}` : `${a}–${b} months`);
const LEVELS = ['', 'Very low', 'Low', 'Medium', 'High', 'Very high'];

export default {
  id: 'income',
  n: 1,
  title: 'Income Stream Map',
  tagline: 'More income sources, less dependency',
  summary: 'Seven income streams ranked for your capital and time, a 12-month roadmap and a resilience checklist.',
  example: () => ({
    sources: [{ name: 'Salary (software engineer)', monthly: 140000 }, { name: 'Savings account interest', monthly: 1500 }],
    capital: 300000,
    hours: 8,
    skills: 'Cloud, DevOps, Python, teaching, writing',
  }),
  blank: () => ({ sources: [blankSource()], capital: 0, hours: '', skills: '' }),

  form(s, set) {
    return el('div', { class: 'form' }, [
      el('div', { class: 'field' }, [
        el('span', { class: 'label' }, 'Current income sources (per month)'),
        s._derived?.sources ? el('p', { class: 'hint' }, 'Read from the income in your statement. Edit the list to make it your own.') : null,
        rowsEditor({
          caption: 'Income sources',
          columns: [{ key: 'name', label: 'Source', placeholder: 'Salary' }, { key: 'monthly', label: 'Per month', type: 'money' }],
          rows: s.sources,
          blank: blankSource,
          addLabel: 'Add source',
          onChange: (sources) => set({ sources }),
        }),
      ]),
      el('div', { class: 'grid-2' }, [
        field('Available capital', moneyInput(s.capital, (n) => set({ capital: n })), 'Money you could invest beyond your emergency fund'),
        field('Available time per week', numberInput(s.hours, (v) => set({ hours: v }), { min: 0, step: 1, placeholder: 'hours' }), 'Hours'),
      ]),
      field('Your skills (optional)', textInput(s.skills, (v) => set({ skills: v }), { placeholder: 'e.g. Excel, design, teaching, cooking' }), 'Helps match service and product ideas to you'),
    ]);
  },

  results(s) {
    const r = analyze(s);
    if (!r.sources.length) return el('p', { class: 'empty' }, 'Add at least one income source with a monthly amount.');
    const nodes = [];
    const depText = { high: 'High dependency', moderate: 'Moderate dependency', low: 'Diversified' }[r.dependency];
    nodes.push(el('div', { class: 'stats' }, [
      stat('Monthly income', money(r.total), `${r.sources.length} source${r.sources.length > 1 ? 's' : ''}`),
      stat('Largest source', pct(r.share), r.largest.name, r.dependency === 'high' ? 'serious' : r.dependency === 'moderate' ? 'warning' : 'good'),
      stat('Dependency', depText, r.dependency === 'high' ? 'One source pays almost everything' : r.dependency === 'moderate' ? 'Getting there' : 'Good spread'),
      stat('Capital · time', `${money(r.capital, { compact: true })} · ${r.hours || 0} h/wk`),
    ]));
    if (r.dependency === 'high') nodes.push(el('p', { class: 'callout warning' }, `${pct(r.share)} of your income comes from ${r.largest.name}. If it stopped, you would lose almost everything at once. Aim to get it below 70% within 12 months.`));

    nodes.push(card('7 income streams for your situation', el('div', { class: 'table-wrap' }, el('table', { class: 'streams' }, [
      el('thead', {}, el('tr', {}, ['#', 'Income stream', 'Difficulty', 'Initial cost', 'Time to income', 'Risk', 'Scalability'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, r.streams.map((x) => el('tr', {}, [
        el('td', { class: 'order' }, String(x.order)),
        el('th', { scope: 'row' }, [
          el('div', {}, [x.name, x.skillMatch ? el('span', { class: 'badge good' }, ' ✓ fits your skills') : null]),
          el('div', { class: 'muted small' }, `${x.type} · ${x.how}`),
          !x.capitalOk ? el('div', { class: 'small warn-text' }, `Stretch: needs about ${money(x.needCapital, { compact: true })} of capital`) : null,
          !x.hoursOk ? el('div', { class: 'small warn-text' }, `Needs about ${x.hours} h/week`) : null,
        ]),
        el('td', {}, [scoreBar(x.difficulty), el('span', { class: 'small' }, ` ${LEVELS[x.difficulty]}`)]),
        el('td', { class: 'nowrap' }, x.needCapital > 0 ? `~${money(x.needCapital, { compact: true })}` : 'None'),
        el('td', { class: 'nowrap' }, tti(x.tti)),
        el('td', {}, [scoreBar(x.risk), el('span', { class: 'small' }, ` ${LEVELS[x.risk]}`)]),
        el('td', {}, [scoreBar(x.scalability), el('span', { class: 'small' }, ` ${LEVELS[x.scalability]}`)]),
      ]))),
    ])), { class: 'wide' }));
    nodes.push(el('p', { class: 'muted small' }, '# is the recommended order: streams that pay soonest for the least money and effort come first, so early income can fund the later ones.'));

    nodes.push(card('12-month roadmap', el('ol', { class: 'timeline' }, r.roadmap.filter((m) => m.items.length).map((m) => el('li', {}, [el('strong', {}, `Month ${m.month}`), el('ul', {}, m.items.map((t) => el('li', {}, t)))])))));

    nodes.push(card('Financial resilience checklist', el('ul', { class: 'checklist' }, r.checklist.map((c) => el('li', { class: c.done === true ? 'ok' : c.done === false ? 'todo' : '' }, [el('span', { class: 'check', 'aria-hidden': 'true' }, c.done === true ? '✓' : c.done === false ? '!' : '☐'), ` ${c.text}`, c.done === true ? el('span', { class: 'sr-only' }, ' (done)') : c.done === false ? el('span', { class: 'sr-only' }, ' (not yet)') : null])))));
    return el('div', { class: 'results-inner' }, nodes);
  },
};
