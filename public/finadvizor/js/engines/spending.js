// Spending Leak Detector: categorise expenses, compare with benchmarks, rank the leaks.
import { num, sum } from '../format.js';

export const FREQ = { daily: 30.4, weekly: 4.33, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };

// Order matters: the first category whose keyword matches wins.
export const CATEGORIES = {
  fees: { label: 'Bank fees & charges', keys: ['fee', 'charge', 'penalty', 'late payment', 'overdraft', 'atm', 'annual fee', 'card interest', 'minimum balance', 'bounce', 'gst on'] },
  subscriptions: { label: 'Subscriptions', keys: ['netflix', 'prime', 'hotstar', 'disney', 'spotify', 'youtube', 'apple', 'icloud', 'google one', 'zee5', 'sonyliv', 'jiocinema', 'jiohotstar', 'audible', 'kindle', 'chatgpt', 'claude', 'adobe', 'canva', 'linkedin', 'xbox', 'playstation', 'game pass', 'swiggy one', 'zomato gold', 'membership', 'subscription', 'gym', 'cult', 'hbo', 'hulu', 'patreon', 'dropbox', 'microsoft 365', 'office 365', 'notion', 'duolingo', 'times prime', 'newspaper', 'magazine'] },
  delivery: { label: 'Food delivery & quick commerce', keys: ['swiggy', 'zomato', 'uber eats', 'ubereats', 'doordash', 'deliveroo', 'grubhub', 'takeaway', 'takeout', 'delivery', 'dunzo', 'blinkit', 'zepto', 'instamart', 'bigbasket now', 'eatsure', 'dominos', "domino's", 'pizza', 'kfc', 'mcdonald'] },
  dining: { label: 'Dining out & coffee', keys: ['restaurant', 'cafe', 'café', 'starbucks', 'coffee', 'chai', 'tea', 'bar', 'pub', 'brunch', 'lunch out', 'dinner out', 'eating out', 'canteen', 'snack'] },
  shopping: { label: 'Impulse & online shopping', keys: ['amazon', 'flipkart', 'myntra', 'meesho', 'ajio', 'nykaa', 'shopping', 'clothes', 'clothing', 'shoes', 'gadget', 'impulse', 'sale', 'mall', 'shein', 'target', 'walmart', 'ebay', 'etsy', 'decor', 'accessories'] },
  insurance: { label: 'Insurance', keys: ['insurance', 'lic', 'policy', 'premium', 'cover', 'mediclaim'] },
  energy: { label: 'Energy, phone & internet', keys: ['electricity', 'power', 'electric', 'gas', 'lpg', 'water', 'internet', 'broadband', 'wifi', 'wi-fi', 'fiber', 'fibre', 'mobile', 'phone', 'recharge', 'airtel', 'jio', 'vodafone', 'dth', 'tata play', 'cable', 'utility', 'utilities', 'heating'] },
  transport: { label: 'Transport', keys: ['uber', 'ola', 'rapido', 'cab', 'taxi', 'lyft', 'fuel', 'petrol', 'diesel', 'parking', 'toll', 'fastag', 'metro', 'bus', 'train', 'auto', 'car wash'] },
  entertainment: { label: 'Entertainment & nights out', keys: ['movie', 'cinema', 'bookmyshow', 'pvr', 'inox', 'game', 'gaming', 'concert', 'party', 'alcohol', 'liquor', 'beer', 'wine', 'club', 'event', 'outing', 'weekend'] },
  habits: { label: 'Small daily habits', keys: ['cigarette', 'smoke', 'vape', 'paan', 'juice', 'energy drink', 'lottery', 'betting', 'bet', 'fantasy', 'dream11', 'candy', 'chips'] },
  groceries: { label: 'Groceries', keys: ['grocery', 'groceries', 'supermarket', 'kirana', 'vegetables', 'fruits', 'milk', 'dmart', 'd-mart', 'bigbasket', 'reliance fresh', 'costco', 'tesco', 'aldi', 'lidl'] },
  housing: { label: 'Housing', keys: ['rent', 'mortgage', 'maintenance', 'society', 'home loan', 'property tax', 'hoa'] },
  debt: { label: 'Loan EMIs', keys: ['emi', 'loan', 'credit card bill', 'repayment'] },
  family: { label: 'Family & education', keys: ['school', 'tuition', 'fees school', 'daycare', 'creche', 'maid', 'help', 'cook', 'nanny', 'parents', 'kids'] },
  health: { label: 'Health', keys: ['doctor', 'medicine', 'pharmacy', 'medical', 'hospital', 'dental', 'clinic'] },
  other: { label: 'Other', keys: [] },
};

// What to do about each leak type. savings = typical share you can cut without pain.
// difficulty and qol (quality-of-life impact): 1 low, 2 medium, 3 high.
const PLAYBOOK = {
  fees: { savings: 1, difficulty: 1, qol: 1, benchmark: 0, actions: ['Switch on auto-pay for the full card bill to stop late fees and interest', 'Ask the bank to waive or reverse fees (they often do once a year)', 'Move to a zero-balance or fee-free account and card'] },
  subscriptions: { savings: 0.5, difficulty: 1, qol: 1, benchmark: 0.02, actions: ['Cancel anything you have not used in the last 30 days', 'Rotate streaming: keep one service at a time, switch monthly', 'Move to annual or family plans for the ones you keep'] },
  delivery: { savings: 0.5, difficulty: 2, qol: 2, benchmark: 0.03, actions: ['Set a weekly delivery cap (e.g. two orders) and track it', 'Batch-cook twice a week so there is always a fallback meal', 'Delete the apps from your home screen; order only from a laptop'] },
  dining: { savings: 0.3, difficulty: 2, qol: 2, benchmark: 0.04, actions: ['Keep the outings you enjoy most, drop the default ones', 'Carry coffee or tea from home on workdays', 'Pick one "treat day" a week instead of every day'] },
  shopping: { savings: 0.35, difficulty: 2, qol: 1, benchmark: 0.05, actions: ['48-hour rule: wait two days before any non-essential buy', 'Unsubscribe from sale emails and app notifications', 'Remove saved cards from shopping apps'] },
  insurance: { savings: 0.2, difficulty: 2, qol: 1, benchmark: 0.06, actions: ['Get three quotes at renewal; do not auto-renew blindly', 'Drop overlapping cover and riders you do not need', 'Raise the deductible where you have an emergency fund'] },
  energy: { savings: 0.12, difficulty: 1, qol: 1, benchmark: 0.06, actions: ['Move phone and internet to a cheaper plan you actually use', 'Bundle mobile, broadband and TV, or drop TV entirely', 'Set the AC/heating 2 degrees milder and switch off standby devices'] },
  transport: { savings: 0.18, difficulty: 2, qol: 2, benchmark: 0.1, actions: ['Swap short cab rides for metro, bus, walking or cycling', 'Plan errands in one trip; carpool to work twice a week', 'Check tyre pressure and service to cut fuel use'] },
  entertainment: { savings: 0.25, difficulty: 2, qol: 2, benchmark: 0.04, actions: ['Set a fixed monthly fun budget and stick to it', 'Swap one paid outing a week for a free one', 'Host at home instead of going out once a month'] },
  habits: { savings: 0.5, difficulty: 3, qol: 2, benchmark: 0.01, actions: ['Track the habit for a week to see the real total', 'Cut by half first instead of quitting overnight', 'Move the money saved to savings the same day'] },
  smallRecurring: { savings: 0.4, difficulty: 2, qol: 1, benchmark: 0, actions: ['List every small recurring charge; they add up silently', 'Cut the ones you would not buy again today', 'Keep a small weekly cash allowance for little treats'] },
};

// Benchmarks for essentials only flag "unusually high" spending, not leaks.
const ESSENTIAL_BENCHMARK = { housing: 0.35, groceries: 0.12, debt: 0.3 };

const regexCache = new Map();
// Match at a word start, and also at a word end for short keys ("bar" must not match "barber").
function keyRegex(k) {
  if (!regexCache.has(k)) {
    const e = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    regexCache.set(k, new RegExp(`(^|[^a-z0-9])${e}${k.length <= 3 ? '($|[^a-z0-9])' : ''}`));
  }
  return regexCache.get(k);
}

export function categorize(name, given) {
  if (given && CATEGORIES[given]) return given;
  const n = ` ${String(name || '').toLowerCase()} `;
  for (const [key, cat] of Object.entries(CATEGORIES)) {
    if (cat.keys.some((k) => keyRegex(k).test(n))) return key;
  }
  return 'other';
}

/** Parses pasted text: one expense per line, "Netflix 649", "Coffee 150 daily", "Rent, 25000, monthly". */
export function parseExpenses(text) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^(name|item|expense)\b.*\b(amount|cost)\b/i.test(line)) continue;
    const freqWord = line.match(/\b(daily|per day|a day|\/day|weekly|per week|a week|\/week|\/wk|monthly|per month|a month|\/month|\/mo|quarterly|yearly|annual|annually|per year|a year|\/year|\/yr)\b|\/(day|week|wk|month|mo|year|yr)\b/i);
    const amounts = [...line.matchAll(/(?:₹|rs\.?|\$|€|£)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|l|lakh|cr)?\b/gi)];
    if (!amounts.length) continue;
    const last = amounts[amounts.length - 1];
    const amount = num(last[1] + (last[2] || ''));
    if (!amount) continue;
    let freq = 'monthly';
    const f = (freqWord?.[0] || '').toLowerCase();
    if (/daily|day/.test(f)) freq = 'daily';
    else if (/week|wk/.test(f)) freq = 'weekly';
    else if (/quarter/.test(f)) freq = 'quarterly';
    else if (/year|yr|annual/.test(f)) freq = 'yearly';
    let name = line.slice(0, last.index).replace(freqWord?.[0] || '', '');
    name = name.replace(/[-–:,|;=\t]+\s*$/g, '').replace(/\s{2,}/g, ' ').trim() || `Expense ${out.length + 1}`;
    out.push({ name, amount, freq });
  }
  return out;
}

const LEVEL = ['', 'Low', 'Medium', 'High'];
const DIFF = ['', 'Easy', 'Medium', 'Hard'];

export function analyze(input) {
  const income = Math.max(0, +input.income || 0);
  const household = Math.max(1, Math.round(+input.household || 1));
  const items = (input.expenses || [])
    .map((e) => ({ ...e, amount: Math.max(0, +e.amount || 0), freq: FREQ[e.freq] ? e.freq : 'monthly' }))
    .filter((e) => e.amount > 0)
    .map((e) => ({ ...e, monthly: e.amount * FREQ[e.freq], category: categorize(e.name, e.category) }));
  if (!items.length) return { empty: true };

  const total = sum(items, (e) => e.monthly);
  const byCat = {};
  for (const e of items) (byCat[e.category] ??= []).push(e);
  const catTotals = Object.entries(byCat)
    .map(([key, list]) => ({ key, label: CATEGORIES[key].label, total: sum(list, (e) => e.monthly), items: list }))
    .sort((a, b) => b.total - a.total);

  // household-size adjustment: shared categories grow slower than headcount
  const scale = 1 + 0.25 * (household - 1);
  const leaks = [];
  for (const c of catTotals) {
    const play = PLAYBOOK[c.key];
    if (!play) continue;
    const bench = income ? play.benchmark * income * (c.key === 'energy' || c.key === 'transport' ? scale : 1) : 0;
    const over = Math.max(0, c.total - bench);
    // Savings: the playbook share of the whole category, but at least what's above benchmark.
    let savings = c.total * play.savings;
    if (income && bench > 0) savings = Math.max(savings * (over > 0 ? 1 : 0.5), Math.min(over, c.total * 0.6));
    if (savings < 1) continue;
    leaks.push(makeLeak(c.key, CATEGORIES[c.key].label, c.total, savings, play, c.items, income ? c.total / income : null, income ? play.benchmark : null));
  }

  // small recurring charges hiding in other categories (daily/weekly small amounts)
  const smallLimit = income ? income * 0.01 : Infinity;
  const smalls = items.filter((e) => (e.freq === 'daily' || e.freq === 'weekly') && e.amount <= smallLimit && !PLAYBOOK[e.category]);
  if (smalls.length) {
    const t = sum(smalls, (e) => e.monthly);
    leaks.push(makeLeak('smallRecurring', 'Recurring small expenses', t, t * PLAYBOOK.smallRecurring.savings, PLAYBOOK.smallRecurring, smalls, income ? t / income : null, null));
  }

  // priority: savings weighted by ease and low quality-of-life impact
  const maxSave = Math.max(...leaks.map((l) => l.savings), 1);
  for (const l of leaks) {
    l.score = (l.savings / maxSave) * 0.45 + ((4 - l.difficulty) / 3) * 0.3 + ((4 - l.qol) / 3) * 0.25;
    l.priority = l.score >= 0.62 ? 3 : l.score >= 0.42 ? 2 : 1;
    l.priorityLabel = LEVEL[l.priority];
  }
  leaks.sort((a, b) => b.score - a.score);

  const essentialsFlags = [];
  for (const [key, share] of Object.entries(ESSENTIAL_BENCHMARK)) {
    const c = catTotals.find((x) => x.key === key);
    if (c && income && c.total / income > share) essentialsFlags.push({ key, label: c.label, share: c.total / income, benchmark: share });
  }

  const totalSavings = sum(leaks, (l) => l.savings);
  const funBudget = income ? Math.round(income * 0.07) : Math.round(total * 0.1);
  return {
    income,
    household,
    items,
    total,
    catTotals,
    leaks,
    totalSavings,
    annualSavings: totalSavings * 12,
    savingsRateBefore: income ? (income - total) / income : null,
    savingsRateAfter: income ? (income - total + totalSavings) / income : null,
    essentialsFlags,
    funBudget,
    plan: thirtyDayPlan(leaks, funBudget),
  };
}

function makeLeak(key, label, monthly, savings, play, items, share, benchmark) {
  return {
    key,
    label,
    monthly,
    savings,
    share,
    benchmark,
    difficulty: play.difficulty,
    difficultyLabel: DIFF[play.difficulty],
    qol: play.qol,
    qolLabel: LEVEL[play.qol],
    actions: play.actions,
    items: items.map((e) => e.name),
  };
}

function thirtyDayPlan(leaks, funBudget) {
  const easy = leaks.filter((l) => l.difficulty === 1);
  const habit = leaks.filter((l) => l.difficulty > 1);
  const weeks = [
    {
      title: 'Week 1 · Quick wins (days 1–7)',
      tasks: [
        'Day 1: Download last month’s bank and card statements; highlight every recurring charge.',
        ...easy.slice(0, 3).map((l, i) => `Day ${i + 2}: ${l.label} — ${l.actions[0].toLowerCase()}.`),
        `Day 6: Open a separate “leak savings” account and set up an automatic transfer for the amount you just freed.`,
        'Day 7: Write down your guilt-free fun budget (below) so cutting never feels like a punishment.',
      ],
    },
    {
      title: 'Week 2 · Bills and contracts (days 8–14)',
      tasks: [
        'Day 8: Call or chat with your phone/internet provider and ask for a retention offer or cheaper plan.',
        'Day 10: Collect three insurance quotes for your next renewal; note the date in your calendar.',
        'Day 12: Check every card and account for annual fees; ask for waivers or downgrade.',
        'Day 14: Recount your recurring total and compare it with day 1.',
      ],
    },
    {
      title: 'Week 3 · Habits (days 15–21)',
      tasks: habit.length
        ? [
            ...habit.slice(0, 3).map((l, i) => `Day ${15 + i * 2}: ${l.label} — ${l.actions[0].toLowerCase()}.`),
            'Day 21: Review the week. Keep what felt easy, loosen what felt painful.',
          ]
        : ['Day 15: Apply the 48-hour rule to every non-essential purchase this week.', 'Day 21: Review the week. Keep what felt easy, loosen what felt painful.'],
    },
    {
      title: 'Week 4 · Lock it in (days 22–30)',
      tasks: [
        'Day 22: Turn the freed money into a standing instruction on payday, not at month-end.',
        'Day 25: Set a monthly 15-minute “money date” to review subscriptions and spending.',
        'Day 28: Pick one goal for the savings (emergency fund, debt, investing).',
        'Day 30: Compare this month’s spending with last month’s and celebrate the difference.',
      ],
    },
  ];
  return { weeks, funBudget };
}
