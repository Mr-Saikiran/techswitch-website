// Income Stream Map: dependency check, 7 ranked income streams, 12-month roadmap, resilience checklist.
import { sum } from '../format.js';

// minCapital is in months of current income, so the catalogue works in any currency.
// difficulty, risk, scalability, pay (earning potential): 1 (low) – 5 (high). tti = months to first income [min, max].
export const STREAMS = [
  { id: 'raise', pay: 5, name: 'Grow your salary', type: 'Salary', difficulty: 2, minCapital: 0, hours: 2, tti: [3, 6], risk: 1, scalability: 2, keys: ['salary', 'job'], skill: [],
    how: 'Ask for a raise, take on a promotable project, or switch jobs for a 15–30% jump.', first: 'List three wins with numbers and book a career conversation with your manager.' },
  { id: 'freelance', pay: 5, name: 'Freelance or consulting services', type: 'Services', difficulty: 2, minCapital: 0.05, hours: 5, tti: [1, 2], risk: 2, scalability: 2, keys: ['freelanc', 'consult', 'contract'], skill: ['develop', 'code', 'design', 'write', 'market', 'data', 'account', 'finance', 'legal', 'cloud', 'devops', 'seo', 'video', 'edit', 'photo', 'analyt', 'hr', 'sales', 'python', 'java', 'excel', 'product'],
    how: 'Sell the skill you already use at work, by the hour or by the project.', first: 'Package one service with a fixed price and send it to five past colleagues.' },
  { id: 'tutoring', pay: 3, name: 'Tutoring, coaching or mentoring', type: 'Services', difficulty: 1, minCapital: 0, hours: 4, tti: [0, 1], risk: 1, scalability: 2, keys: ['tutor', 'coach', 'teach', 'mentor'], skill: ['teach', 'math', 'science', 'english', 'language', 'music', 'fitness', 'yoga', 'exam', 'interview', 'code'],
    how: 'Teach what you know: school subjects, exams, languages, fitness or interview prep.', first: 'Post an offer in two local or alumni groups with a free first session.' },
  { id: 'sip', pay: 3, name: 'Index fund investing (monthly SIP)', type: 'Investments', difficulty: 1, minCapital: 0.1, hours: 0.5, tti: [6, 12], risk: 3, scalability: 4, keys: ['sip', 'mutual', 'index', 'etf', 'stock', 'invest'], skill: [],
    how: 'Automate a monthly investment into a low-cost broad-market index fund and leave it to compound.', first: 'Open a direct-plan or low-fee brokerage account and set an automatic monthly investment.' },
  { id: 'dividends', pay: 2, name: 'Dividend stocks or dividend ETFs', type: 'Dividends', difficulty: 2, minCapital: 3, hours: 1, tti: [1, 3], risk: 3, scalability: 3, keys: ['dividend'], skill: ['finance', 'invest', 'stock'],
    how: 'Hold dividend-paying index funds or blue-chip stocks for regular payouts.', first: 'Compare three dividend ETFs by yield, expense ratio and payout history.' },
  { id: 'fixed', pay: 1, name: 'Fixed income (deposits, bonds, debt funds)', type: 'Investments', difficulty: 1, minCapital: 1, hours: 0.5, tti: [1, 3], risk: 1, scalability: 2, keys: ['fd', 'fixed deposit', 'bond', 'interest', 'debt fund', 'rd'], skill: [],
    how: 'Ladder deposits or bonds so a slice matures every few months as predictable interest.', first: 'Split savings beyond your emergency fund into three deposits with staggered maturities.' },
  { id: 'reit', pay: 2, name: 'REITs and InvITs', type: 'Investments', difficulty: 2, minCapital: 0.5, hours: 0.5, tti: [1, 3], risk: 3, scalability: 3, keys: ['reit', 'invit'], skill: [],
    how: 'Get rental-style income from listed real-estate trusts without buying property.', first: 'Shortlist two listed REITs and read their latest distribution history.' },
  { id: 'rental', pay: 3, name: 'Rental property income', type: 'Rental', difficulty: 4, minCapital: 24, hours: 3, tti: [3, 6], risk: 3, scalability: 3, keys: ['rent', 'property', 'tenant'], skill: ['real estate'],
    how: 'Buy and let a property, or let out a property you already own.', first: 'Work out the net rental yield (rent minus costs ÷ price) for three properties near you.' },
  { id: 'assets', pay: 2, name: 'Rent out what you already own', type: 'Rental', difficulty: 1, minCapital: 0, hours: 2, tti: [0, 1], risk: 2, scalability: 1, keys: ['airbnb', 'parking', 'room'], skill: [],
    how: 'A spare room, parking spot, car, camera or tools can earn while you are not using them.', first: 'List one unused asset on a rental marketplace this week.' },
  { id: 'digital', pay: 4, name: 'Digital products (templates, e-books, courses)', type: 'Digital products', difficulty: 3, minCapital: 0.1, hours: 6, tti: [3, 6], risk: 2, scalability: 5, keys: ['course', 'ebook', 'template', 'digital', 'gumroad'], skill: ['design', 'write', 'teach', 'excel', 'notion', 'code', 'finance', 'photo', 'video', 'music'],
    how: 'Build once, sell many times: a template, checklist, e-book or short course.', first: 'Ask 10 people in your field which problem they would pay to have solved, then pre-sell it.' },
  { id: 'affiliate', pay: 3, name: 'Content and affiliate marketing', type: 'Affiliate marketing', difficulty: 3, minCapital: 0.05, hours: 6, tti: [6, 12], risk: 3, scalability: 5, keys: ['affiliate', 'blog', 'youtube', 'instagram', 'newsletter', 'content'], skill: ['write', 'video', 'market', 'seo', 'photo', 'social'],
    how: 'Publish useful content in a niche and earn from affiliate links, sponsors and ads.', first: 'Pick a niche you know, plan 12 posts or videos, and publish the first two.' },
  { id: 'business', pay: 3, name: 'Small side business (e-commerce, reselling, food)', type: 'Side business', difficulty: 4, minCapital: 1, hours: 8, tti: [2, 4], risk: 4, scalability: 4, keys: ['business', 'shop', 'store', 'resell', 'ecommerce'], skill: ['sales', 'market', 'cook', 'bake', 'craft', 'design'],
    how: 'Sell physical products online or locally; start with low stock or made-to-order.', first: 'Sell 10 units to friends and local groups before buying any inventory.' },
  { id: 'gig', pay: 1, name: 'Part-time or weekend gig work', type: 'Services', difficulty: 1, minCapital: 0, hours: 8, tti: [0, 1], risk: 1, scalability: 1, keys: ['gig', 'part-time', 'part time', 'weekend'], skill: [],
    how: 'Flexible paid work on your own schedule for quick, reliable cash.', first: 'Sign up on one gig platform and block two fixed slots a week.' },
];

export function analyze(input) {
  const sources = (input.sources || []).map((s) => ({ name: (s.name || '').trim() || 'Income', monthly: Math.max(0, +s.monthly || 0) })).filter((s) => s.monthly > 0);
  const capital = Math.max(0, +input.capital || 0);
  const hours = Math.max(0, +input.hours || 0);
  const skills = String(input.skills || '').toLowerCase();
  const total = sum(sources, (s) => s.monthly);
  const largest = sources.reduce((a, s) => (s.monthly > (a?.monthly ?? -1) ? s : a), null);
  const share = total ? largest.monthly / total : 0;
  const dependency = !sources.length ? 'none' : share >= 0.8 ? 'high' : share >= 0.5 ? 'moderate' : 'low';
  const existing = sources.map((s) => s.name.toLowerCase()).join(' ');

  const base = total || 1;
  const ranked = STREAMS.map((s) => {
    const needCapital = s.minCapital * base;
    const capitalOk = capital >= needCapital;
    const hoursOk = hours >= s.hours;
    const already = s.id !== 'raise' && s.keys.some((k) => existing.includes(k));
    const skillHits = s.skill.filter((k) => skills.includes(k)).length;
    const skillMatch = skillHits > 0;
    const speed = 5 - Math.min(4, s.tti[0] / 3);
    let score = (6 - s.difficulty) * 0.9 + s.scalability * 0.8 + (6 - s.risk) * 0.8 + speed * 0.9 + s.pay * 0.8;
    if (skillMatch) score += Math.min(4, 1 + skillHits);
    if (!capitalOk) score -= 4 + Math.min(4, needCapital / Math.max(capital, 1) / 4);
    if (!hoursOk) score -= 2 * Math.min(3, (s.hours - hours) / Math.max(hours, 1));
    if (already) score -= 3;
    if (s.id === 'raise' && dependency === 'high') score += 1;
    return { ...s, needCapital, capitalOk, hoursOk, already, skillMatch, score };
  }).sort((a, b) => b.score - a.score);

  // One stream per type first (salary, services, investments, dividends, rental, digital, affiliate, business),
  // so the map covers different kinds of income; then fill to 7 with the next best.
  const picks = [];
  const types = new Set();
  for (const x of ranked) if (!types.has(x.type) && !x.already) { types.add(x.type); picks.push(x); }
  picks.splice(7);
  for (const x of ranked) if (picks.length < 7 && !picks.includes(x)) picks.push(x);
  // implementation order: what pays soonest for least money and effort goes first
  const ordered = [...picks].sort((a, b) => a.tti[0] + a.needCapital / base + a.difficulty * 0.5 - (b.tti[0] + b.needCapital / base + b.difficulty * 0.5));
  ordered.forEach((s, i) => { s.order = i + 1; });

  return {
    sources,
    total,
    largest,
    share,
    dependency,
    capital,
    hours,
    streams: ordered,
    roadmap: roadmap(ordered, hours),
    checklist: checklist({ dependency, sources, share }),
  };
}

function roadmap(streams, hours) {
  // Start a new stream every 1–2 months, sooner if there are spare hours.
  const gap = hours >= 15 ? 1 : hours >= 8 ? 1.5 : 2;
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, items: [] }));
  streams.forEach((s, i) => {
    const start = Math.min(12, 1 + Math.floor(i * gap));
    const firstIncome = Math.min(12, start + Math.max(1, s.tti[0]));
    months[start - 1].items.push(`Start: ${s.name}. ${s.first}`);
    if (firstIncome > start && firstIncome <= 12) months[firstIncome - 1].items.push(`${s.name}: aim for the first income this month.`);
    const review = firstIncome + 2;
    if (review <= 12) months[review - 1].items.push(`${s.name}: review it. Double down if it pays well per hour; drop it if not.`);
  });
  months[2].items.push('Quarter check: income by source, hours spent, and what to stop.');
  months[5].items.push('Half-year check: is your largest source below 70% of income yet?');
  months[8].items.push('Quarter check: raise prices or automate the stream that earns most per hour.');
  months[11].items.push('Year-end: write next year’s plan; move profits into investments.');
  return months;
}

function checklist({ dependency, sources, share }) {
  return [
    { done: sources.length >= 2, text: 'At least two income sources' },
    { done: share < 0.7, text: 'No single source above 70% of income' },
    { done: null, text: 'Emergency fund of 6 months of expenses in a separate account' },
    { done: null, text: 'Health and term life insurance that covers your dependents' },
    { done: null, text: 'Investments run on autopilot every payday' },
    { done: null, text: 'High-interest debt (cards, personal loans) paid off or on a plan' },
    { done: null, text: 'A skill you are paid for outside your job' },
    { done: null, text: 'Updated CV and LinkedIn, even when you are not looking' },
    { done: null, text: 'Separate account or ledger for side-income and its taxes' },
    { done: null, text: 'Monthly 30-minute review of income by source' },
    ...(dependency === 'high' ? [{ done: false, text: 'A second stream that could cover essentials for 3 months if your main income stopped' }] : []),
  ];
}
