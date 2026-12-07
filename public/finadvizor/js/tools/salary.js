import { el, field, moneyInput, numberInput, textInput, card, stat, copyText } from '../ui.js';
import { money, pct } from '../format.js';
import { analyze } from '../engines/salary.js';

export default {
  id: 'salary',
  n: 4,
  title: 'Salary Negotiation Script Generator',
  tagline: 'The exact words to ask for what you’re worth',
  summary: 'Three scripts (raise, counteroffer, “no budget”), objection answers, alternatives and a 1-hour practice routine.',
  example: () => ({
    role: 'Senior DevOps Engineer',
    company: 'Fintech',
    years: 7,
    current: 2200000,
    target: 2700000,
    wins: 'cut cloud costs by 28% (₹40 lakh a year)\nled the migration of 60 services to Kubernetes with zero downtime\nmentored four engineers, two of whom were promoted',
  }),
  blank: () => ({ role: '', company: '', years: '', current: 0, target: 0, wins: '' }),

  form(s, set) {
    return el('div', { class: 'form' }, [
      el('div', { class: 'grid-2' }, [
        field('Your position', textInput(s.role, (v) => set({ role: v }), { placeholder: 'Product Manager' })),
        field('Company or industry', textInput(s.company, (v) => set({ company: v }), { placeholder: 'SaaS, banking, Acme Corp…' })),
        field('Years of experience', numberInput(s.years, (v) => set({ years: v }), { min: 0, step: 1 })),
        field('Current salary or offer (per year)', moneyInput(s.current, (n) => set({ current: n })), s._derived?.current ? 'Estimated from the salary credits in your data (take-home × 12). Type your gross pay or CTC if you know it.' : null),
        field('Target salary (per year)', moneyInput(s.target, (n) => set({ target: n }))),
      ]),
      field('Your key results (optional, one per line)', textInput(s.wins, (v) => set({ wins: v }), { multiline: true, rows: 4, placeholder: 'grew sign-ups 35% in six months\nshipped the billing revamp a month early' }), 'Numbers make the argument. These are written into the scripts.'),
    ]);
  },

  results(s) {
    const r = analyze(s, (n) => money(n));
    if (r.empty) return el('p', { class: 'empty' }, 'Enter your current salary (or offer) and your target to generate the scripts.');
    const nodes = [];
    nodes.push(el('div', { class: 'stats' }, [
      stat('Raise you’re asking for', pct(r.raise), `${money(r.current)} → ${money(r.target)}`),
      stat('Open with (anchor)', money(r.anchor), 'about 7% above target, so you land near it'),
      stat('Target', money(r.target)),
      stat('Walk-away point', money(r.floor), 'below this, use the alternatives'),
    ]));
    r.flags.forEach((f) => nodes.push(el('p', { class: 'callout warning' }, f)));

    nodes.push(card('Your three scripts', el('div', { class: 'tabs-local' }, r.scripts.map((sc, i) => {
      const plain = `${sc.title}\n\nMain argument: ${sc.argument}\n\n${sc.lines.map((l) => `${l.label}: ${l.text}`).join('\n')}`;
      return el('details', { class: 'script', open: i === 0 }, [
        el('summary', {}, sc.title),
        el('p', { class: 'muted' }, sc.when),
        el('p', {}, [el('strong', {}, 'Main argument: '), sc.argument]),
        el('dl', { class: 'script-lines' }, sc.lines.flatMap((l) => [el('dt', {}, l.label), el('dd', {}, l.text)])),
        el('button', { type: 'button', class: 'btn ghost small', onclick: () => copyText(plain, 'Script copied') }, 'Copy script'),
      ]);
    }))));

    nodes.push(card('Likely objections and how to answer', el('dl', { class: 'qa' }, r.objections.flatMap((o) => [el('dt', {}, o.q), el('dd', {}, o.a)]))));
    nodes.push(card('If they can’t raise the salary, ask for…', el('ul', { class: 'alts' }, r.alternatives.map((a) => el('li', {}, [el('strong', {}, a.name), el('span', {}, a.ask)])))));
    nodes.push(card('Market data to research first', el('ul', { class: 'checklist' }, r.research.map((t) => el('li', {}, t)))));
    nodes.push(card('1-hour practice routine before the conversation', el('ol', { class: 'timeline compact' }, r.practice.map((p) => el('li', {}, [el('strong', {}, p.time), el('span', {}, ` ${p.task}`)])))));
    return el('div', { class: 'results-inner' }, nodes);
  },
};
