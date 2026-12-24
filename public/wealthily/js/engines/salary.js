// Salary Negotiation Script Generator: numbers, three scripts, objections, alternatives, practice routine.
// Text is built with a `money` formatter passed in, so the engine stays currency-agnostic.

/** Rounds up to three significant figures, so the ask sounds deliberate rather than random. */
export function niceNumber(n) {
  if (n <= 0) return 0;
  const mag = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 2);
  return Math.ceil(n / mag) * mag;
}

export function level(years) {
  if (years < 3) return 'early-career';
  if (years < 8) return 'mid-career';
  if (years < 13) return 'senior';
  return 'lead';
}

export function analyze(input, money) {
  const role = (input.role || '').trim() || 'your role';
  const company = (input.company || '').trim() || 'your company';
  const years = Math.max(0, +input.years || 0);
  const current = Math.max(0, +input.current || 0);
  const target = Math.max(0, +input.target || 0);
  const wins = String(input.wins || '').split(/\n|;/).map((s) => s.trim()).filter(Boolean);
  if (!current || !target) return { empty: true };

  const raise = target / current - 1;
  const anchor = niceNumber(target * 1.07);
  const floor = niceNumber(Math.max(current * 1.05, target * 0.93));
  const lvl = level(years);
  const win1 = wins[0] || '[your biggest result this year, with a number: revenue, savings, time, users]';
  const win2 = wins[1] || '[a second result: a project you led, a problem you fixed, people you trained]';
  const win3 = wins[2] || '[a responsibility you took on beyond your job description]';
  const m = money;

  const flags = [];
  if (target <= current) flags.push('Your target is not above your current pay. Set a target at least 8–10% higher.');
  else if (raise < 0.05) flags.push('A raise under 5% barely beats inflation. Consider aiming for 8–15%.');
  if (raise > 0.3) flags.push('A jump over 30% is usually only won with a promotion, a role change or an outside offer. Bring strong market data.');

  const scripts = [
    {
      key: 'raise',
      title: 'Asking for a raise',
      when: 'In a scheduled 1:1, ideally 1–2 months before budgets are set, not in a hallway.',
      argument: `You are delivering at ${lvl} level as ${role} with ${years} years of experience, and the market pays ${m(target)}+ for that.`,
      lines: [
        { label: 'Open', text: `“Thanks for making time. I’d like to talk about my compensation and how it reflects the work I’m doing as ${role}.”` },
        { label: 'Evidence', text: `“Over the last year I ${win1}. I also ${win2}, and ${win3}.”` },
        { label: 'Market', text: `“I’ve researched what ${role}s with ${years} years of experience earn in ${company === 'your company' ? 'our industry' : company}. The range I’m seeing is around ${m(floor)} to ${m(anchor)}.”` },
        { label: 'The ask', text: `“Based on that, I’m asking for my salary to move to ${m(anchor)}.”` },
        { label: 'Then stop', text: 'Stay silent after the number. Let them answer first, even if the pause feels long.' },
        { label: 'Close', text: '“What would we need to do to make this happen in this cycle?” Agree a date for the answer, then confirm by email the same day.' },
      ],
    },
    {
      key: 'counter',
      title: 'Counteroffer after receiving an offer',
      when: 'After the written offer arrives. Thank them, ask for 24–48 hours, then reply by phone or video.',
      argument: `You are excited about the role, and a ${role} with your track record is valued at ${m(target)}–${m(anchor)} in this market.`,
      lines: [
        { label: 'Enthusiasm', text: `“Thank you, I’m genuinely excited about joining ${company} as ${role}.”` },
        { label: 'Anchor', text: `“Based on my ${years} years of experience, especially ${win1}, and the market rate for this role, I was expecting a base closer to ${m(anchor)}.”` },
        { label: 'The ask', text: `“If you can get the base to ${m(anchor)}, I’m ready to sign this week.”` },
        { label: 'Then stop', text: 'Silence again. Let the recruiter respond or take it back to the hiring manager.' },
        { label: 'If they meet you halfway', text: `“I appreciate that. Could we close the gap with a signing bonus of ${m(Math.max(0, anchor - floor))} or a guaranteed review at 6 months?”` },
        { label: 'Close', text: 'Ask for the final offer in writing before you resign from your current job.' },
      ],
    },
    {
      key: 'nobudget',
      title: 'When they say “there’s no budget”',
      when: 'Any time the answer is “we can’t right now”. Your goal is a written plan, not a fight.',
      argument: 'Budget limits are real but temporary. Trade timing and non-cash value now for a committed raise later.',
      lines: [
        { label: 'Acknowledge', text: '“I understand budgets are tight, and I appreciate you being open about it.”' },
        { label: 'Reframe', text: `“My goal is to get my pay in line with the ${m(target)} market rate for my role. Can we agree on a plan to get there?”` },
        { label: 'Ask for specifics', text: '“What exactly would I need to deliver, and by when, for this to be approved?”' },
        { label: 'Lock in timing', text: '“Could we put a salary review in writing for 90 days from today, using those goals?”' },
        { label: 'Trade for now', text: '“In the meantime, could we look at a one-off bonus, extra leave, a learning budget or more remote days?”' },
        { label: 'Close', text: 'Send a recap email the same day: the goals, the date, and what was agreed.' },
      ],
    },
  ];

  const objections = [
    { q: '“That’s above our range for this role.”', a: `“I understand. What is the top of the range? If the base can’t move, can we bridge the gap to ${m(target)} with a bonus or a review in 6 months?”` },
    { q: '“You’re already at the top of your band.”', a: '“Then let’s talk about what the next level looks like. Which skills or results would put me in the next band, and can we set a date to review?”' },
    { q: '“Let’s wait for the annual review cycle.”', a: '“I’m happy to do that. Can we agree now on the number we’ll discuss, and confirm it in writing, so it’s not a fresh start in the review?”' },
    { q: '“Others at your level earn less.”', a: '“I can only speak to my results and the market rate. Here is what I delivered and what the market pays for it.”' },
    { q: '“We need to see more from you first.”', a: '“That’s fair. What specifically would you need to see, and by when? If I hit those, can we agree the raise will follow?”' },
    { q: '“What number do you have in mind?” (asked first)', a: `“Based on my research for a ${role} with ${years} years’ experience, I’m targeting ${m(anchor)}.” Say one number, not a range.` },
    { q: '“This is our best and final offer.”', a: '“Thank you. Before I decide, is there any flexibility on signing bonus, start date, leave or the first review date?”' },
  ];

  const alternatives = [
    { name: 'Signing or performance bonus', ask: `“Could we close the gap with a one-time bonus of ${m(Math.max(0, target - current))}?”` },
    { name: 'Remote or hybrid work', ask: '“Could I work remotely two more days a week? It saves me commuting time and cost.”' },
    { name: 'Professional development', ask: '“Would you fund a certification or course this year, plus time to study?”' },
    { name: 'Extra vacation time', ask: '“Could we add five extra days of paid leave instead?”' },
    { name: 'Salary review in 90 days', ask: '“Can we put a formal salary review in writing for 90 days from now, with agreed goals?”' },
    { name: 'Title or scope change', ask: '“Could my title reflect the work I already do? It helps me and the team.”' },
    { name: 'Equity, ESOPs or retirement match', ask: '“Is there room in equity or a higher retirement contribution?”' },
  ];

  const research = [
    'Salary sites for your role, city and years: Glassdoor, LinkedIn Salary, Levels.fyi (tech), Payscale, AmbitionBox or Naukri (India)',
    'Job posts that list a pay range for the same title, at 5–10 similar companies',
    'Your company’s pay bands or levels for your role, if they are published internally',
    'Total compensation, not just base: bonus, equity, benefits, retirement match, leave',
    'Two or three conversations with recruiters or peers at other companies',
    'What a replacement would cost your employer: hiring time, recruiter fees, ramp-up',
    'Industry salary surveys or reports from recruitment firms for the current year',
  ];

  const practice = [
    { time: '0–10 min', task: 'Write your three strongest results with numbers. Cut anything vague.' },
    { time: '10–20 min', task: `Pin down three figures: your anchor (${m(anchor)}), your target (${m(target)}) and your walk-away (${m(floor)}).` },
    { time: '20–30 min', task: 'Read your script aloud three times. Record yourself once and listen back for hedging words (“just”, “maybe”, “sort of”).' },
    { time: '30–45 min', task: 'Role-play the objections with a friend (or ask Claude to play your manager). Practise each answer twice.' },
    { time: '45–50 min', task: 'Practise the ask and the silence: say the number, then count to ten without speaking.' },
    { time: '50–55 min', task: 'Prepare your fallbacks in order: which alternative you would accept first, second and third.' },
    { time: '55–60 min', task: 'Write the recap email template you will send after the meeting. Then stop; rest before the real conversation.' },
  ];

  return { role, company, years, current, target, raise, anchor, floor, level: lvl, flags, scripts, objections, alternatives, research, practice };
}
