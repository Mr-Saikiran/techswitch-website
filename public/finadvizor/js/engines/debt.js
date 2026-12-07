// Debt Elimination Engine: snowball, avalanche and hybrid payoff simulations.
import { sum } from '../format.js';

const MAX_MONTHS = 600;

export const STRATEGIES = {
  snowball: {
    name: 'Snowball',
    rule: 'Pay off the smallest balance first.',
    pros: ['Quick first win keeps you motivated', 'Fewer bills to track, sooner', 'Simple to follow'],
    cons: ['Usually costs more interest than avalanche', 'A large high-rate debt can linger'],
  },
  avalanche: {
    name: 'Avalanche',
    rule: 'Pay off the highest interest rate first.',
    pros: ['Lowest total interest', 'Usually the fastest to debt-free', 'Every extra payment works hardest'],
    cons: ['First payoff can take a long time', 'Needs patience when the top-rate debt is large'],
  },
  hybrid: {
    name: 'Hybrid',
    rule: 'Clear up to two quick wins (debts you can finish in about 3 months), then go by highest rate.',
    pros: ['An early win for motivation', 'Most of the avalanche interest savings', 'Removes small nagging bills'],
    cons: ['Slightly more interest than pure avalanche', 'Needs one judgement call on what is "quick"'],
  },
};

export function cleanDebts(debts) {
  return (debts || [])
    .map((d, i) => ({
      id: d.id ?? `d${i}`,
      name: (d.name || `Debt ${i + 1}`).trim(),
      balance: Math.max(0, +d.balance || 0),
      rate: Math.max(0, +d.rate || 0),
      min: Math.max(0, +d.min || 0),
    }))
    .filter((d) => d.balance > 0);
}

export function order(strategy, debts, extra) {
  const byBalance = (a, b) => a.balance - b.balance || b.rate - a.rate;
  const byRate = (a, b) => b.rate - a.rate || a.balance - b.balance;
  if (strategy === 'snowball') return [...debts].sort(byBalance);
  if (strategy === 'avalanche') return [...debts].sort(byRate);
  const quick = [...debts]
    .filter((d) => d.balance <= 3 * (d.min + extra))
    .sort(byBalance)
    .slice(0, 2);
  const rest = debts.filter((d) => !quick.includes(d)).sort(byRate);
  return [...quick, ...rest];
}

/**
 * Month-by-month simulation. Every debt gets its minimum; the extra amount plus
 * the minimums freed by paid-off debts go to the first unpaid debt in `ordered`.
 */
export function simulate(ordered, extra) {
  const debts = ordered.map((d) => ({ ...d, left: d.balance }));
  const budget = sum(debts, (d) => d.min) + Math.max(0, extra);
  const schedule = [];
  let totalInterest = 0;
  let month = 0;
  const paidOff = {};

  while (debts.some((d) => d.left > 0.005) && month < MAX_MONTHS) {
    month++;
    let pool = budget;
    const pay = {};
    let interestThisMonth = 0;
    for (const d of debts) {
      if (d.left <= 0.005) continue;
      const i = (d.left * d.rate) / 1200;
      d.left += i;
      interestThisMonth += i;
    }
    totalInterest += interestThisMonth;
    for (const d of debts) {
      if (d.left <= 0.005) continue;
      const p = Math.min(d.min, d.left, pool);
      d.left -= p;
      pool -= p;
      pay[d.id] = p;
    }
    for (const d of debts) {
      if (pool <= 0.005) break;
      if (d.left <= 0.005) continue;
      const p = Math.min(d.left, pool);
      d.left -= p;
      pool -= p;
      pay[d.id] = (pay[d.id] || 0) + p;
    }
    for (const d of debts) if (d.left <= 0.005 && !paidOff[d.id]) { d.left = 0; paidOff[d.id] = month; }
    schedule.push({
      month,
      interest: interestThisMonth,
      payments: debts.map((d) => pay[d.id] || 0),
      balances: debts.map((d) => d.left),
      total: sum(debts, (d) => d.left),
    });
  }

  const finished = debts.every((d) => d.left <= 0.005);
  return {
    finished,
    months: finished ? month : Infinity,
    totalInterest,
    totalPaid: sum(ordered, (d) => d.balance) + totalInterest,
    monthlyPayment: budget,
    debts: ordered,
    payoffOrder: [...ordered].sort((a, b) => (paidOff[a.id] ?? 1e9) - (paidOff[b.id] ?? 1e9)).map((d) => ({ ...d, month: paidOff[d.id] ?? null })),
    schedule,
  };
}

export function analyze(input) {
  const debts = cleanDebts(input.debts);
  const extra = Math.max(0, +input.extra || 0);
  if (!debts.length) return { empty: true };

  const totalDebt = sum(debts, (d) => d.balance);
  const totalMin = sum(debts, (d) => d.min);
  const firstMonthInterest = sum(debts, (d) => (d.balance * d.rate) / 1200);
  const results = {};
  for (const key of Object.keys(STRATEGIES)) results[key] = simulate(order(key, debts, extra), extra);
  const minimumsOnly = simulate(order('avalanche', debts, 0), 0);

  const s = results.snowball, a = results.avalanche, h = results.hybrid;
  const gap = s.totalInterest - a.totalInterest;
  const hybridGap = h.totalInterest - a.totalInterest;
  let pick = 'avalanche';
  let reason = 'never';
  if (a.finished) {
    if (gap <= Math.max(0.01 * totalDebt, 1)) { pick = 'snowball'; reason = 'small-gap'; }
    else if (hybridGap <= 0.35 * gap && h.payoffOrder[0]?.id !== a.payoffOrder[0]?.id) { pick = 'hybrid'; reason = 'hybrid-close'; }
    else reason = 'avalanche-saves';
  }

  return {
    debts,
    extra,
    totalDebt,
    totalMin,
    firstMonthInterest,
    underwater: totalMin + extra <= firstMonthInterest,
    results,
    minimumsOnly,
    pick,
    reason,
    gap,
    hybridGap,
    firstWin: { snowball: s.payoffOrder[0]?.month, avalanche: a.payoffOrder[0]?.month, hybrid: h.payoffOrder[0]?.month },
  };
}
