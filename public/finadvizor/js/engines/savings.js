// Automated Savings System: savings hierarchy, automation rate, rules and a 3-scenario simulation.

export const GOALS = {
  emergency: 'Emergency fund',
  travel: 'Travel',
  investment: 'Investing',
  home: 'Buying a home',
  debt: 'Paying off debt',
};

// Where each bucket's money should live, by currency region.
const ACCOUNTS = {
  INR: {
    starter: 'Savings account with auto-sweep FD, at a different bank from your salary account',
    emergency: 'Liquid mutual fund or sweep-in FD (money in 1 working day)',
    travel: 'Recurring deposit (RD) timed to the trip month',
    home: 'Short-term FD ladder or short-duration debt fund for the down payment',
    investment: 'Direct-plan index fund SIP (e.g. Nifty 50 / Nifty Next 50)',
    debt: 'Automatic extra payment to the highest-interest loan or card',
    retirement: 'EPF/VPF, PPF and NPS',
  },
  USD: {
    starter: 'High-yield savings account at a separate bank',
    emergency: 'High-yield savings or money market account',
    travel: 'Named high-yield savings sub-account (bucket)',
    home: 'High-yield savings, CDs or T-bills timed to your purchase date',
    investment: 'Broad index fund or ETF in a brokerage account',
    debt: 'Automatic extra payment to the highest-APR debt',
    retirement: '401(k) up to the employer match, then a Roth/Traditional IRA',
  },
  GBP: {
    starter: 'Easy-access savings account at a separate bank',
    emergency: 'Easy-access savings or Cash ISA',
    travel: 'Regular saver or a savings pot',
    home: 'Lifetime ISA (first home) or fixed-rate savings',
    investment: 'Stocks & Shares ISA with a global index fund',
    debt: 'Automatic overpayment on the highest-APR debt',
    retirement: 'Workplace pension (take the full match) and SIPP',
  },
  default: {
    starter: 'Separate high-interest savings account',
    emergency: 'High-interest instant-access savings or money market fund',
    travel: 'Dedicated savings pot or sub-account',
    home: 'Fixed-term deposits timed to your purchase date',
    investment: 'Low-cost broad index fund or ETF',
    debt: 'Automatic extra payment to the highest-interest debt',
    retirement: 'Tax-advantaged retirement account with any employer match',
  },
};

export const accountsFor = (currency) => ACCOUNTS[currency] || ACCOUNTS.default;

export function analyze(input, currency = 'INR') {
  const income = Math.max(0, +input.income || 0);
  const fixed = Math.max(0, +input.fixed || 0);
  const variable = Math.max(0, +input.variable || 0);
  const current = Math.max(0, +input.current || 0);
  const goal = GOALS[input.goal] ? input.goal : 'emergency';
  const goalAmount = Math.max(0, +input.goalAmount || 0);
  const stability = input.stability === 'variable' ? 'variable' : 'stable';
  const annualReturn = Math.max(0, Math.min(15, input.annualReturn === '' || input.annualReturn == null ? 6 : +input.annualReturn)) / 100;
  if (!income) return { empty: true };

  const expenses = fixed + variable;
  const surplus = income - expenses;
  const surplusRate = surplus / income;
  const starter = Math.round(expenses || fixed || income * 0.5);
  const efMonths = stability === 'variable' ? 6 : 4;
  const emergency3 = 3 * (expenses || fixed);
  const emergency6 = 6 * (expenses || fixed);
  const emergencyTarget = efMonths * (expenses || fixed);

  // Save half of what is left after expenses, in 5% steps, between 5% and 40% of income.
  const recRate = Math.max(0.05, Math.min(0.4, Math.floor((Math.max(0, surplusRate) * 0.5 * 100) / 5) * 5 / 100));
  const recAmount = Math.round(income * recRate);
  const tight = surplusRate < 0.1;

  const acc = accountsFor(currency);
  const hierarchy = [
    { step: 1, name: 'Starter emergency fund', target: starter, account: acc.starter, note: '1 month of expenses. Do this before anything else.' },
    { step: 2, name: `Full emergency fund (${efMonths} months)`, target: emergencyTarget, account: acc.emergency, note: `Range 3–6 months: ${efMonths} months because your income is ${stability}.` },
    goal === 'emergency'
      ? { step: 3, name: 'Long-term investing', target: null, account: acc.investment, note: 'Once the emergency fund is full, redirect the same transfer here.' }
      : { step: 3, name: GOALS[goal], target: goalAmount || null, account: acc[goal], note: goal === 'debt' ? 'Extra payments go to the highest-interest debt first.' : 'Your main goal, in its own named account.' },
    { step: 4, name: 'Retirement', target: null, account: acc.retirement, note: 'Take any employer match from day one, even while building the emergency fund.' },
  ];

  const scenarios = [
    { key: 'small', name: 'Small', rate: Math.max(0.03, recRate - 0.05) },
    { key: 'moderate', name: 'Moderate', rate: recRate },
    { key: 'aggressive', name: 'Aggressive', rate: Math.min(Math.max(recRate + 0.1, recRate), Math.max(recRate, surplusRate * 0.9)) },
  ].map((s) => ({ ...s, monthly: Math.round(income * s.rate), ...simulate({ start: current, monthly: Math.round(income * s.rate), annualReturn, starter, emergencyTarget, goalAmount: goal === 'emergency' ? 0 : goalAmount, stepUp: input.stepUp === false ? 0 : income * 0.01, cap: Math.max(Math.round(income * s.rate), surplus * 0.9) }) }));

  return {
    income, fixed, variable, expenses, current, goal, goalAmount, stability, annualReturn,
    surplus, surplusRate, starter, emergency3, emergency6, emergencyTarget, efMonths,
    recRate, recAmount, tight,
    hierarchy,
    rules: [
      'Keep savings at a different bank from your spending account, with no debit card and no app on your home screen.',
      'Name every account after its goal (“Emergency – do not touch”, “Goa trip 2027”).',
      'Write down what counts as an emergency: job loss, medical, urgent repair. A sale is not an emergency.',
      '72-hour rule: wait three days before any withdrawal that is not on that list.',
      'If you use the emergency fund, refill it before restarting goal savings.',
      'Never pause the payday transfer; lower it if you must, but keep it running.',
    ],
    stepUp: [
      'Raise the transfer by 1% of income every 3 months until you reach your target rate.',
      'Save at least half of every pay rise, bonus and tax refund on the day it arrives.',
      'When a loan or EMI ends, keep paying the same amount into savings.',
      'Re-check the plan every 6 months or after any big life change.',
    ],
    scenarios,
  };
}

/**
 * Month-by-month balance with monthly compounding. Every 3 months the transfer grows by
 * `stepUp` (1% of income by default), up to `cap`.
 */
export function simulate({ start, monthly, annualReturn, starter, emergencyTarget, goalAmount, stepUp = 0, cap = Infinity, months = 36 }) {
  const r = annualReturn / 12;
  let bal = start;
  let contrib = monthly;
  const points = [{ month: 0, balance: bal }];
  let starterAt = bal >= starter ? 0 : null;
  let emergencyAt = bal >= emergencyTarget ? 0 : null;
  let goalAt = goalAmount && bal >= emergencyTarget + goalAmount ? 0 : null;
  for (let m = 1; m <= months; m++) {
    if (stepUp && m > 1 && (m - 1) % 3 === 0) contrib = Math.max(contrib, Math.min(cap, contrib + stepUp));
    bal = bal * (1 + r) + contrib;
    points.push({ month: m, balance: bal });
    if (starterAt == null && bal >= starter) starterAt = m;
    if (emergencyAt == null && bal >= emergencyTarget) emergencyAt = m;
    if (goalAmount && goalAt == null && bal >= emergencyTarget + goalAmount) goalAt = m;
  }
  return { points, at12: points[12].balance, at24: points[24].balance, at36: points[36].balance, starterAt, emergencyAt, goalAt };
}
