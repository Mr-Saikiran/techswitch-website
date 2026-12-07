// The overview: a one-line result for each module from the shared profile, how much it matters
// (money per month and urgency), and what is still missing. Pure functions.
import { money, pct, monthLabel, duration } from '../format.js';
import { analyze as spending } from './spending.js';
import { analyze as debt, STRATEGIES } from './debt.js';
import { analyze as savings } from './savings.js';
import { analyze as income } from './income.js';
import { analyze as salary } from './salary.js';
import { analyze as hustle } from './sidehustle.js';
import { withStatement } from './statement.js';

export const GROUPS = [
  { id: 'cut', label: 'Spend & owe less', blurb: 'Stop leaks and clear debt' },
  { id: 'save', label: 'Save & grow', blurb: 'Automate saving and build buffers' },
  { id: 'earn', label: 'Earn more', blurb: 'Grow and spread your income' },
];

// Group, the data each module uses, and roughly how long its own questions take.
export const MODULES = {
  spending: { group: 'cut', uses: ['Statement', 'Expenses', 'Income'], minutes: 2 },
  debt: { group: 'cut', uses: ['Loans', 'EMIs'], minutes: 3 },
  savings: { group: 'save', uses: ['Income', 'Spending', 'Savings goal'], minutes: 2 },
  income: { group: 'earn', uses: ['Income sources', 'Skills', 'Capital'], minutes: 3 },
  salary: { group: 'earn', uses: ['Salary', 'Career'], minutes: 4 },
  hustle: { group: 'earn', uses: ['Skills', 'Time', 'Budget'], minutes: 4 },
};

/**
 * { status: 'ready' | 'needs', headline, detail, need, impact (money a month), urgent }
 * s is the module's view state (from viewState), f the profile facts.
 */
export function insight(id, s, f) {
  const inc = f.income;
  switch (id) {
    case 'spending': {
      const r = spending(withStatement(s));
      if (r.empty) return { status: 'needs', need: 'Import a statement or list your expenses', headline: 'Find the leaks in your spending', impact: 0 };
      const top = r.leaks[0];
      return {
        status: 'ready',
        headline: r.leaks.length ? `${money(r.totalSavings)}/mo to win back from ${r.leaks.length} leak${r.leaks.length > 1 ? 's' : ''}` : 'No obvious leaks found',
        detail: [top ? `Biggest: ${top.label.toLowerCase()} (save ~${money(top.savings)}/mo).` : '', inc ? `Spending is ${pct(r.total / inc)} of income.` : ''].filter(Boolean).join(' '),
        impact: r.totalSavings,
        urgent: inc > 0 && r.total > inc,
      };
    }
    case 'debt': {
      const r = debt(s);
      const named = (s.debts || []).filter((d) => (d.name || '').trim() || +d.min);
      if (r.empty) {
        return named.length && f.emi
          ? { status: 'needs', need: `Add balances and rates for ${named.length} loan${named.length > 1 ? 's' : ''} found in your spending`, headline: `${money(f.emi)}/mo goes to EMIs${inc ? ` (${pct(f.emi / inc)} of income)` : ''}`, impact: f.emi * 0.05, urgent: inc > 0 && f.emi / inc > 0.4 }
          : { status: 'needs', need: 'Add your loans and cards', headline: 'Plan the fastest way out of debt', impact: 0 };
      }
      const best = r.results[r.pick];
      const saved = r.minimumsOnly.finished && best.finished ? r.minimumsOnly.totalInterest - best.totalInterest : 0;
      return {
        status: 'ready',
        headline: r.underwater ? 'Payments do not cover the interest' : best.finished ? `Debt-free by ${monthLabel(best.months)} with ${STRATEGIES[r.pick].name.toLowerCase()}` : 'Not paid off on this budget',
        detail: r.underwater ? `Interest is ${money(r.firstMonthInterest)} this month; the balance is growing.` : `${money(r.totalDebt)} owed. ${saved > 0 ? `Saves ${money(saved)} in interest vs minimums, ${duration(best.months)} to go.` : ''}`,
        impact: best.finished ? saved / Math.max(1, best.months) : r.firstMonthInterest,
        urgent: r.underwater || (inc > 0 && r.totalMin / inc > 0.4),
      };
    }
    case 'savings': {
      const r = savings(s);
      if (r.empty) return { status: 'needs', need: 'Add your monthly income', headline: 'Put saving on autopilot', impact: 0 };
      return {
        status: 'ready',
        headline: r.surplus <= 0 ? 'Nothing is left to save yet' : `Automate ${money(r.recAmount)}/mo (${pct(r.recRate)}) on payday`,
        detail: `${money(r.surplus)} left after expenses. Emergency fund target ${money(r.emergencyTarget, { compact: true })}${r.current >= r.emergencyTarget ? ' is covered.' : `, ${money(Math.max(0, r.emergencyTarget - r.current), { compact: true })} to go.`}`,
        impact: Math.max(0, r.recAmount),
        urgent: r.surplus <= 0,
      };
    }
    case 'income': {
      const r = income(s);
      if (!r.sources.length) return { status: 'needs', need: 'Add your income sources', headline: 'Reduce dependence on one income', impact: 0 };
      const next = r.streams[0];
      return {
        status: 'ready',
        headline: r.dependency === 'low' ? `Income is spread across ${r.sources.length} sources` : `${pct(r.share)} of income comes from ${r.largest.name}`,
        detail: next ? `Start with ${next.name.toLowerCase()}: 7 new streams ranked for your capital, time and skills.` : '',
        impact: r.dependency === 'high' ? r.total * 0.05 : r.dependency === 'moderate' ? r.total * 0.02 : 0,
        urgent: false,
      };
    }
    case 'salary': {
      const r = salary(s, (n) => money(n));
      if (r.empty) return { status: 'needs', need: s.current ? 'Add your target salary' : 'Add your salary and target', headline: 'Negotiate your next raise', impact: 0 };
      return { status: 'ready', headline: `Open at ${money(r.anchor, { compact: true })}, settle near ${money(r.target, { compact: true })}`, detail: `A ${pct(r.raise)} raise; walk-away point ${money(r.floor, { compact: true })}. Three scripts ready.`, impact: Math.max(0, (r.target - r.current) / 12) * 0.7, urgent: false };
    }
    case 'hustle': {
      const r = hustle(s, inc);
      if (r.empty) return { status: 'needs', need: 'Add your skills or ideas', headline: 'Test a side hustle before you invest', impact: 0 };
      return { status: 'ready', headline: `Best fit: ${r.best.idea}`, detail: `${r.best.total.toFixed(1)} / 5 across eight criteria, with a 30-day plan to a first customer.`, impact: inc * 0.03, urgent: false };
    }
    default:
      return { status: 'needs', headline: '', impact: 0 };
  }
}

/** Adds priority (3 high … 1 low) and a recommendation score. */
export function rank(items, income) {
  return items.map((it) => {
    const share = income > 0 ? it.impact / income : it.impact > 0 ? 0.02 : 0;
    const score = (it.urgent ? 1 : 0) + share * 10 + (it.status === 'ready' ? 0.05 : 0);
    const priority = it.urgent || share >= 0.08 ? 3 : share >= 0.025 ? 2 : 1;
    return { ...it, score, priority };
  });
}
