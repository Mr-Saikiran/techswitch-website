// Side Hustle Validator: score up to 5 ideas on 8 criteria, pick the best, build a 30-day plan.

export const CRITERIA = [
  { key: 'ease', label: 'Ease of starting', weight: 1 },
  { key: 'speed', label: 'Speed to first income', weight: 1.2 },
  { key: 'demand', label: 'Market demand', weight: 1.2 },
  { key: 'competition', label: 'Competition (5 = little)', weight: 0.8 },
  { key: 'margin', label: 'Profit margin', weight: 1 },
  { key: 'scalability', label: 'Scalability', weight: 0.8 },
  { key: 'skills', label: 'Skills fit', weight: 1 },
  { key: 'risk', label: 'Risk (5 = safest)', weight: 1 },
];

// s: base scores in CRITERIA order (skills is filled per user). cost: start-up cost level, 0 none – 3 high.
// hours: weekly hours it usually takes. channels: where the first customers come from.
export const ARCHETYPES = [
  { id: 'freelance-dev', name: 'Freelance web/app development', keys: ['web', 'app', 'website', 'develop', 'code', 'coding', 'software', 'wordpress', 'shopify'], skills: ['develop', 'code', 'javascript', 'python', 'react', 'web', 'software', 'engineer'], s: [4, 4, 4, 2, 5, 2, 0, 4], cost: 0, hours: 8, channels: ['Upwork', 'past colleagues and LinkedIn', 'local businesses without a good website'], unit: 'project' },
  { id: 'design', name: 'Graphic or UI design', keys: ['design', 'logo', 'brand', 'ui', 'ux', 'canva', 'figma'], skills: ['design', 'figma', 'photoshop', 'illustrator', 'ui', 'ux', 'creative'], s: [4, 4, 4, 2, 5, 2, 0, 4], cost: 0, hours: 6, channels: ['Fiverr and Behance', 'Instagram/LinkedIn portfolio', 'startups and local shops'], unit: 'project' },
  { id: 'writing', name: 'Freelance writing or copywriting', keys: ['writ', 'copy', 'content', 'blog', 'article', 'ghostwrit', 'resume'], skills: ['writ', 'english', 'content', 'market', 'seo', 'edit'], s: [5, 4, 4, 2, 5, 2, 0, 4], cost: 0, hours: 5, channels: ['LinkedIn posts and DMs', 'Upwork/Contra', 'agencies that outsource writing'], unit: 'article' },
  { id: 'tutoring', name: 'Tutoring or online classes', keys: ['tutor', 'teach', 'class', 'lesson', 'coaching class', 'exam', 'math', 'language'], skills: ['teach', 'math', 'science', 'english', 'language', 'music', 'exam'], s: [5, 5, 4, 3, 4, 2, 0, 5], cost: 0, hours: 4, channels: ['parents’ WhatsApp groups and society boards', 'Superprof, Preply or UrbanPro', 'school and college alumni groups'], unit: 'session' },
  { id: 'coaching', name: 'Fitness, career or life coaching', keys: ['coach', 'fitness', 'trainer', 'yoga', 'diet', 'nutrition', 'career', 'interview'], skills: ['fitness', 'yoga', 'coach', 'hr', 'recruit', 'nutrition', 'mentor'], s: [4, 4, 4, 2, 5, 3, 0, 4], cost: 1, hours: 5, channels: ['Instagram reels with tips', 'friends-of-friends referrals', 'corporate wellness or HR contacts'], unit: 'client' },
  { id: 'consulting', name: 'Consulting in your professional field', keys: ['consult', 'advis', 'strategy', 'audit', 'devops', 'cloud', 'marketing', 'finance', 'tax', 'legal'], skills: ['consult', 'manage', 'cloud', 'devops', 'finance', 'account', 'tax', 'legal', 'market', 'data', 'sales'], s: [3, 4, 4, 3, 5, 3, 0, 4], cost: 0, hours: 5, channels: ['your LinkedIn network', 'former employers and clients', 'industry Slack/Discord groups'], unit: 'engagement' },
  { id: 'smm', name: 'Social media management', keys: ['social media', 'instagram', 'smm', 'reels', 'influencer'], skills: ['social', 'market', 'content', 'design', 'video', 'write'], s: [4, 4, 4, 2, 4, 3, 0, 4], cost: 0, hours: 6, channels: ['local cafes, gyms, salons and clinics', 'D2C brands on Instagram', 'LinkedIn outreach'], unit: 'client' },
  { id: 'video', name: 'Video editing', keys: ['video', 'edit', 'youtube editing', 'reel'], skills: ['video', 'premiere', 'final cut', 'davinci', 'edit', 'after effects'], s: [4, 4, 5, 3, 4, 2, 0, 4], cost: 1, hours: 6, channels: ['YouTubers and podcasters (DM with a sample edit)', 'Fiverr/Upwork', 'agencies'], unit: 'video' },
  { id: 'photo', name: 'Photography', keys: ['photo', 'wedding', 'shoot', 'portrait'], skills: ['photo', 'camera', 'lightroom'], s: [3, 4, 4, 2, 4, 2, 0, 3], cost: 2, hours: 6, channels: ['friends’ events and birthdays', 'Instagram portfolio', 'small brands needing product photos'], unit: 'shoot' },
  { id: 'va', name: 'Virtual assistant / admin support', keys: ['virtual assistant', 'va', 'admin', 'data entry', 'bookkeep', 'excel'], skills: ['excel', 'admin', 'organis', 'organiz', 'account', 'bookkeep', 'english'], s: [5, 5, 4, 2, 3, 2, 0, 5], cost: 0, hours: 6, channels: ['busy founders and consultants on LinkedIn', 'OnlineJobs/Upwork', 'local small businesses'], unit: 'hour' },
  { id: 'reselling', name: 'Reselling or thrift flipping', keys: ['resell', 'thrift', 'flip', 'second hand', 'secondhand', 'olx', 'ebay', 'sneaker'], skills: ['sales', 'negotiat', 'fashion'], s: [4, 5, 4, 3, 3, 3, 0, 3], cost: 2, hours: 6, channels: ['OLX, Facebook Marketplace, eBay', 'Instagram store', 'local flea markets'], unit: 'item' },
  { id: 'pod', name: 'Print on demand or merch', keys: ['print on demand', 'pod', 't-shirt', 'tshirt', 'merch', 'mug', 'sticker'], skills: ['design', 'market'], s: [4, 2, 3, 1, 3, 4, 0, 4], cost: 1, hours: 5, channels: ['Etsy or Redbubble', 'Instagram/Pinterest', 'niche communities'], unit: 'order' },
  { id: 'handmade', name: 'Handmade products / crafts', keys: ['handmade', 'craft', 'candle', 'jewel', 'art', 'paint', 'crochet', 'resin'], skills: ['craft', 'art', 'paint', 'design', 'creative'], s: [3, 3, 3, 3, 3, 2, 0, 3], cost: 2, hours: 8, channels: ['Instagram and WhatsApp catalogue', 'Etsy/Amazon Karigar', 'weekend markets and pop-ups'], unit: 'order' },
  { id: 'food', name: 'Home food, baking or tiffin service', keys: ['bake', 'baking', 'cake', 'food', 'tiffin', 'cook', 'meal', 'catering', 'snack'], skills: ['cook', 'bake', 'chef', 'food'], s: [3, 4, 5, 3, 3, 2, 0, 3], cost: 2, hours: 10, channels: ['housing-society WhatsApp groups', 'office colleagues', 'Swiggy/Zomato home-chef listings'], unit: 'order' },
  { id: 'content', name: 'YouTube, newsletter or content creation', keys: ['youtube', 'channel', 'newsletter', 'podcast', 'creator', 'vlog', 'tiktok'], skills: ['video', 'write', 'speak', 'content', 'edit', 'social'], s: [4, 1, 4, 1, 4, 5, 0, 3], cost: 1, hours: 8, channels: ['YouTube Shorts and search', 'cross-posting on LinkedIn/Instagram', 'collabs with similar creators'], unit: 'sponsor or sale' },
  { id: 'course', name: 'Online course or digital product', keys: ['course', 'ebook', 'e-book', 'template', 'digital product', 'notion', 'gumroad', 'workshop'], skills: ['teach', 'write', 'design', 'excel', 'notion', 'code', 'finance', 'expert'], s: [3, 2, 4, 3, 5, 5, 0, 4], cost: 1, hours: 6, channels: ['a free webinar or mini-guide that leads to the paid product', 'LinkedIn/Twitter audience', 'Gumroad/Topmate'], unit: 'sale' },
  { id: 'saas', name: 'Micro-SaaS or app', keys: ['saas', 'software product', 'micro', 'chrome extension', 'plugin', 'bot'], skills: ['develop', 'code', 'software', 'engineer', 'product'], s: [2, 2, 4, 3, 5, 5, 0, 3], cost: 1, hours: 10, channels: ['communities where the problem is discussed (Reddit, Slack)', 'Product Hunt', 'cold email to 50 target users'], unit: 'subscriber' },
  { id: 'dropship', name: 'Dropshipping / e-commerce store', keys: ['dropship', 'ecommerce', 'e-commerce', 'online store', 'shopify store', 'amazon seller'], skills: ['market', 'ads', 'sales', 'ecommerce'], s: [3, 3, 3, 1, 2, 4, 0, 2], cost: 2, hours: 8, channels: ['paid social ads with a small test budget', 'marketplaces (Amazon, Flipkart, Meesho)', 'influencer seeding'], unit: 'order' },
  { id: 'services-local', name: 'Local services (pet care, cleaning, repairs, events)', keys: ['pet', 'dog', 'clean', 'repair', 'handyman', 'event', 'dj', 'decor', 'plant', 'garden', 'babysit'], skills: ['repair', 'pet', 'music', 'event', 'handy'], s: [5, 5, 4, 3, 3, 1, 0, 4], cost: 1, hours: 6, channels: ['neighbourhood WhatsApp/Nextdoor groups', 'flyers in your building', 'Urban Company / Rover'], unit: 'job' },
  { id: 'translation', name: 'Translation or transcription', keys: ['translat', 'transcri', 'subtitle', 'caption'], skills: ['language', 'english', 'hindi', 'french', 'german', 'spanish', 'japanese', 'write'], s: [4, 4, 3, 2, 4, 2, 0, 5], cost: 0, hours: 5, channels: ['ProZ and Upwork', 'YouTubers who need subtitles', 'local legal or immigration firms'], unit: 'page' },
];

const GENERIC = { id: 'generic', name: '', keys: [], skills: [], s: [3, 3, 3, 3, 3, 3, 0, 3], cost: 1, hours: 6, channels: ['friends, family and colleagues', 'online communities where your customers already are', 'a simple landing page shared on social media'], unit: 'sale' };

const COST_SHARE = [0, 0.02, 0.08, 0.25]; // rough start-up cost as a share of a typical monthly salary
const clamp15 = (x) => Math.max(1, Math.min(5, Math.round(x)));

export function matchArchetype(idea) {
  const t = ` ${String(idea || '').toLowerCase()} `;
  let best = null;
  let bestHits = 0;
  for (const a of ARCHETYPES) {
    const hits = a.keys.filter((k) => (k.length <= 3 ? new RegExp(`(^|[^a-z])${k}([^a-z]|$)`).test(t) : t.includes(k))).length;
    if (hits > bestHits) { best = a; bestHits = hits; }
  }
  return best;
}

export function suggestIdeas(skills, taken = [], n = 5) {
  const s = String(skills || '').toLowerCase();
  const takenIds = new Set(taken.map((i) => matchArchetype(i)?.id).filter(Boolean));
  const scored = ARCHETYPES.filter((a) => !takenIds.has(a.id))
    .map((a) => ({ a, hits: a.skills.filter((k) => s.includes(k)).length }))
    .sort((x, y) => y.hits - x.hits || y.a.s[0] + y.a.s[1] - (x.a.s[0] + x.a.s[1]));
  return scored.slice(0, n).map((x) => x.a.name);
}

export function scoreIdea(idea, { skills, hours, budget, typicalIncome }) {
  const a = matchArchetype(idea) || { ...GENERIC, name: idea };
  const s = String(skills || '').toLowerCase();
  // a skill named in both the idea and the skills list counts too ("Python tutoring" + "Python")
  const ideaWords = String(idea || '').toLowerCase().split(/[^a-z0-9+#]+/).filter((w) => w.length >= 3 && !['for', 'and', 'the', 'with'].includes(w));
  const skillHits = a.skills.filter((k) => s.includes(k)).length + ideaWords.filter((w) => s.includes(w)).length;
  const scores = Object.fromEntries(CRITERIA.map((c, i) => [c.key, a.s[i]]));
  scores.skills = a === GENERIC || !a.skills.length ? 3 : skillHits >= 2 ? 5 : skillHits === 1 ? 4 : 2;
  const notes = [];
  const costEstimate = COST_SHARE[a.cost] * (typicalIncome || 0);
  if (budget != null && typicalIncome && costEstimate > budget) {
    scores.ease = clamp15(scores.ease - 1);
    scores.risk = clamp15(scores.risk - 1);
    notes.push('Start-up costs may exceed your budget; start smaller or pre-sell first.');
  }
  if (hours && a.hours > hours) {
    scores.speed = clamp15(scores.speed - 1);
    notes.push(`Usually needs about ${a.hours} hours a week; you have ${hours}.`);
  }
  if (scores.skills <= 2) notes.push('You would need to learn the core skill first.');
  return { idea, archetype: a.id, archetypeName: a.name, channels: a.channels, unit: a.unit, scores, notes };
}

export function total(scores) {
  const wsum = CRITERIA.reduce((t, c) => t + c.weight, 0);
  return CRITERIA.reduce((t, c) => t + (scores[c.key] || 0) * c.weight, 0) / wsum;
}

/**
 * input: { skills, hours, budget, ideas: [string], overrides: { [idea]: { [criterion]: 1-5 } } }
 * typicalIncome is only used to compare start-up costs with the budget.
 */
export function analyze(input, typicalIncome = 0) {
  const hours = Math.max(0, +input.hours || 0);
  const budget = input.budget === '' || input.budget == null ? null : Math.max(0, +input.budget || 0);
  let ideas = (input.ideas || []).map((s) => String(s).trim()).filter(Boolean).slice(0, 5);
  const suggested = ideas.length < 5 ? suggestIdeas(input.skills, ideas, 5 - ideas.length) : [];
  ideas = [...ideas, ...suggested];
  if (!ideas.length) return { empty: true };

  const rows = ideas.map((idea) => {
    const r = scoreIdea(idea, { skills: input.skills, hours, budget, typicalIncome });
    const o = input.overrides?.[idea] || {};
    for (const [k, v] of Object.entries(o)) if (v >= 1 && v <= 5) r.scores[k] = +v;
    r.suggested = suggested.includes(idea);
    r.total = total(r.scores);
    return r;
  });
  const best = [...rows].sort((a, b) => b.total - a.total)[0];
  return { rows, best, suggested, plan: plan(best, hours) };
}

function plan(best, hours) {
  const outreach = hours >= 10 ? 10 : hours >= 5 ? 5 : 3;
  const [c1, c2, c3] = best.channels;
  return {
    goal: `Land your first paying customer for “${best.idea}” within 30 days.`,
    weeks: [
      { title: 'Week 1 · Define and validate (days 1–7)', tasks: [
        'Day 1: Write your offer in one sentence: who it is for, the problem it solves, the price.',
        'Day 2: List 20 people or businesses who might pay for it today.',
        'Day 3: Check 5 competitors: their prices, reviews, and what customers complain about.',
        `Day 4: Set up the minimum storefront: a profile or one-page site plus a payment link. Spend less than a day.`,
        `Day 5–7: Talk to 5 potential customers via ${c1}. Ask about the problem, not your idea.`,
      ] },
      { title: 'Week 2 · Pre-sell (days 8–14)', tasks: [
        `Day 8: Reach out to ${outreach} people a day via ${c1} and ${c2}.`,
        'Day 9: Offer a founding-customer price (20–30% off) for the first three buyers.',
        'Day 11: Make one sample, portfolio piece or demo you can show.',
        'Day 14: Checkpoint: at least one “yes” or deposit. If zero, change the offer or price, not the effort.',
      ] },
      { title: 'Week 3 · Deliver (days 15–21)', tasks: [
        'Day 15: Deliver to your first customer, over-delivering on speed and communication.',
        'Day 18: Ask for a testimonial and two referrals.',
        `Day 19: Try your third channel: ${c3}.`,
        'Day 21: Track hours spent and money earned so far; work out your real hourly rate.',
      ] },
      { title: 'Week 4 · Decide (days 22–30)', tasks: [
        'Day 22: Raise the price for new customers if you had more interest than time.',
        'Day 25: Turn what you repeated into a checklist or template so the next sale is faster.',
        'Day 28: Set up simple bookkeeping: one account for side income, 25–30% set aside for tax.',
        'Day 30: Go / no-go: continue if you made at least one sale and the hourly rate beats your alternatives; otherwise test idea #2.',
      ] },
    ],
  };
}
