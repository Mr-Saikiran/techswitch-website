import { el, field, moneyInput, numberInput, rowsEditor, card, stat, levelBadge, toast } from '../ui.js';
import { money, pct } from '../format.js';
import { analyze, parseExpenses, CATEGORIES } from '../engines/spending.js';
import { withStatement } from '../engines/statement.js';
import { importPanel, statementNote } from './statement-ui.js';

let rebuildForm = () => {};

const FREQS = [['monthly', 'Monthly'], ['weekly', 'Weekly'], ['daily', 'Daily'], ['quarterly', 'Quarterly'], ['yearly', 'Yearly']];
const CAT_OPTIONS = [['', 'Auto'], ...Object.entries(CATEGORIES).map(([k, c]) => [k, c.label])];
const blankExpense = () => ({ name: '', amount: 0, freq: 'monthly', category: '' });

export default {
  id: 'spending',
  n: 3,
  title: 'Spending Leak Detector',
  tagline: 'Find the money that slips away every month',
  summary: 'Spot subscriptions, delivery, fees and small habits, ranked by savings and effort, with a 30-day plan.',
  example: () => ({
    income: 120000,
    household: 2,
    expenses: [
      { name: 'Rent', amount: 32000, freq: 'monthly' },
      { name: 'Groceries', amount: 9000, freq: 'monthly' },
      { name: 'Swiggy / Zomato', amount: 7500, freq: 'monthly' },
      { name: 'Netflix', amount: 649, freq: 'monthly' },
      { name: 'Amazon Prime', amount: 1499, freq: 'yearly' },
      { name: 'Spotify', amount: 139, freq: 'monthly' },
      { name: 'JioHotstar', amount: 299, freq: 'monthly' },
      { name: 'Gym membership (rarely go)', amount: 2500, freq: 'monthly' },
      { name: 'Coffee at work', amount: 180, freq: 'daily' },
      { name: 'Uber / Ola', amount: 6000, freq: 'monthly' },
      { name: 'Electricity', amount: 3200, freq: 'monthly' },
      { name: 'Mobile + broadband', amount: 1800, freq: 'monthly' },
      { name: 'Credit card late fee', amount: 1200, freq: 'monthly' },
      { name: 'Online shopping', amount: 8000, freq: 'monthly' },
      { name: 'Weekend outings', amount: 1500, freq: 'weekly' },
      { name: 'Health insurance', amount: 24000, freq: 'yearly' },
    ],
  }),
  blank: () => ({ income: 0, household: 1, expenses: [blankExpense()], statement: null }),

  // The spending inputs are everyone's data, so they live on the Your data page (app.js shows this form there).
  dataForm(s, set, rebuild) {
    rebuildForm = rebuild;
    const paste = el('textarea', { rows: 4, placeholder: 'Netflix 649\nCoffee 150 daily\nSwiggy 6,000\nCar insurance 18000 yearly' });
    return el('div', { class: 'form' }, [
      el('div', { class: 'grid-2' }, [
        field('Monthly income (after tax)', moneyInput(s.income, (n) => set({ income: n }))),
        field('Household size', numberInput(s.household, (v) => set({ household: v }), { min: 1, step: 1 }), 'People sharing the budget'),
      ]),
      importPanel(s, set, rebuild),
      el('details', { class: 'paste' }, [
        el('summary', {}, 'Paste a list of expenses'),
        field('One expense per line. Add “daily”, “weekly” or “yearly” where it applies.', paste),
        el('div', { class: 'btn-row' }, [
          el('button', { type: 'button', class: 'btn small', onclick: () => {
            const items = parseExpenses(paste.value);
            if (!items.length) return toast('No amounts found. Try “Netflix 649”.');
            set((cur) => ({ expenses: [...cur.expenses.filter((e) => e.name || e.amount), ...items.map((e) => ({ ...e, category: '' }))] }));
            paste.value = '';
            toast(`Added ${items.length} expense${items.length > 1 ? 's' : ''}`);
            rebuild();
          } }, 'Add to list'),
        ]),
      ]),
      el('div', { class: 'field' }, [
        el('span', { class: 'label' }, s.statement?.txns?.length ? 'More expenses (not in the statement)' : 'Expenses'),
        rowsEditor({
          caption: 'Expenses',
          columns: [
            { key: 'name', label: 'Expense', placeholder: 'Netflix' },
            { key: 'amount', label: 'Amount', type: 'money' },
            { key: 'freq', label: 'How often', type: 'select', options: FREQS },
            { key: 'category', label: 'Category', type: 'select', options: CAT_OPTIONS },
          ],
          rows: s.expenses,
          blank: blankExpense,
          addLabel: 'Add expense',
          onChange: (expenses) => set({ expenses }),
        }),
      ]),
    ]);
  },

  results(s, set) {
    const r = analyze(withStatement(s));
    if (r.empty) return el('p', { class: 'empty' }, 'Add your expenses, paste a list, or import a statement to find the leaks.');
    const nodes = [];
    const note = statementNote(s.statement, set, () => rebuildForm());
    if (note) nodes.push(note);
    nodes.push(el('div', { class: 'stats' }, [
      stat('Monthly spending', money(r.total), r.income ? `${pct(r.total / r.income)} of income` : null),
      stat('Leaks found', String(r.leaks.length), r.leaks.length ? `${r.leaks.filter((l) => l.priority === 3).length} high priority` : null),
      stat('Potential savings', `${money(r.totalSavings)}/mo`, `${money(r.annualSavings)} a year`, 'good'),
      r.income ? stat('Savings rate', `${pct(Math.max(0, r.savingsRateBefore))} → ${pct(Math.max(0, r.savingsRateAfter))}`, 'now → after fixing leaks') : null,
    ]));
    if (r.income && r.total > r.income) nodes.push(el('p', { class: 'callout serious', role: 'alert' }, `You are spending ${money(r.total - r.income)} more than you earn each month. Start with the high-priority leaks below this week.`));

    if (r.leaks.length) {
      nodes.push(card('Spending leaks, by priority', el('div', { class: 'table-wrap' }, el('table', { class: 'leaks' }, [
        el('thead', {}, el('tr', {}, ['Leak', 'Spending / mo', 'Potential savings', 'Difficulty', 'Quality-of-life hit', 'Priority'].map((h, i) => el('th', { scope: 'col', class: i === 1 || i === 2 ? 'num' : '' }, h)))),
        el('tbody', {}, r.leaks.map((l) => el('tr', {}, [
          el('th', { scope: 'row' }, [el('div', {}, l.label), el('div', { class: 'muted small' }, l.items.slice(0, 4).join(', ') + (l.items.length > 4 ? ` +${l.items.length - 4} more` : '')), l.share != null && l.benchmark ? el('div', { class: 'muted small' }, `${pct(l.share, 1)} of income · guide ≤ ${pct(l.benchmark)}`) : null]),
          el('td', { class: 'num' }, money(l.monthly)),
          el('td', { class: 'num strong' }, money(l.savings)),
          el('td', {}, levelBadge(l.difficulty, l.difficultyLabel, { goodWhenHigh: false })),
          el('td', {}, levelBadge(l.qol, l.qolLabel, { goodWhenHigh: false })),
          el('td', {}, levelBadge(l.priority, l.priorityLabel)),
        ]))),
      ]))));

      nodes.push(card('What to do about each leak', el('div', { class: 'leak-actions' }, r.leaks.map((l) => el('div', { class: 'leak-action' }, [
        el('h4', {}, [l.label, el('span', { class: 'muted' }, ` · save ~${money(l.savings)}/mo`)]),
        el('ul', {}, l.actions.map((a) => el('li', {}, a))),
      ])))));
    }

    if (r.essentialsFlags.length) {
      nodes.push(card('Essentials worth a second look', el('ul', {}, r.essentialsFlags.map((f) => el('li', {}, `${f.label} take ${pct(f.share)} of income (a common guide is under ${pct(f.benchmark)}). Not a leak, but the biggest lever over the next year.`)))));
    }

    // where the money goes: one bar per category
    const max = r.catTotals[0]?.total || 1;
    nodes.push(card('Where the money goes', el('div', { class: 'bars', role: 'list' }, r.catTotals.map((c) => el('div', { class: 'bar-row', role: 'listitem' }, [
      el('span', { class: 'bar-label' }, c.label),
      el('span', { class: 'bar-track' }, el('span', { class: 'bar-fill', style: `width:${Math.max(1.5, (c.total / max) * 100)}%` })),
      el('span', { class: 'bar-value' }, money(c.total)),
    ])))));

    nodes.push(card('Your 30-day plan (no financial prison)', [
      el('p', { class: 'callout' }, [el('strong', {}, `Guilt-free fun budget: ${money(r.plan.funBudget)} a month. `), 'Spend it on whatever you enjoy, no tracking, no guilt. Cutting leaks is about the spending you don’t value, not the spending you love.']),
      ...r.plan.weeks.map((w) => el('div', { class: 'week' }, [el('h4', {}, w.title), el('ul', { class: 'checklist' }, w.tasks.map((t) => el('li', {}, t)))])),
    ]));
    return el('div', { class: 'results-inner' }, nodes);
  },
};
