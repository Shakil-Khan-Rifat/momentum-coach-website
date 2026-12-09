// Shared by server.js (Node) and the browser (static GitHub Pages build).
// Lead scoring, the template plan used when Gemini is unavailable, and sample leads.
(function (root) {
  const uuid = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

// ---------- lead scoring (deterministic, so the coach can trust it) ----------
function scoreLead(a) {
  let s = 0;
  s += { 'Under $100/mo': 0, '$100–200/mo': 15, '$200–400/mo': 28, '$400+/mo': 35 }[a.budget] || 0;
  s += { '8 weeks': 20, '3 months': 16, '6 months': 9, 'No rush, I want it to last': 6 }[a.timeline] || 0;
  s += a.event ? 10 : 0;
  s += { '2 days': 4, '3 days': 8, '4 days': 10, '5+ days': 10 }[a.days] || 0;
  s += a.whatsapp ? 8 : 0;
  s += a.failed.length >= 2 ? 10 : a.failed.length ? 6 : 2; // pain = motivation to get help
  s += a.diet === 'Already tracking' ? 4 : 7;
  const score = Math.min(100, s);
  return { score, tier: score >= 65 ? 'hot' : score >= 40 ? 'warm' : 'cold' };
}

// Used when Gemini is unreachable, so the demo never dead-ends.
function fallbackPlan(a) {
  const u = a.unit;
  const diff = a.currentWeight && a.goalWeight ? Math.abs(a.currentWeight - a.goalWeight) : null;
  const sessions = parseInt(a.days, 10) || 3;
  const lose = a.goal === 'Lose fat';
  return {
    headline: `${a.name}'s ${a.goal.toLowerCase()} kickstart`,
    intro: `${a.name}, you've got ${a.days.toLowerCase()} a week and you want to ${a.goal.toLowerCase()}${a.event ? ` before ${a.event}` : ''}. That's enough to make real progress if we stop guessing. Here's how your first month would look.`,
    weeks: [
      { week: 1, title: 'Build the base', training: `${sessions} full-body sessions: squat, push, hinge, pull, carry. 3 sets each, leave 2 reps in the tank.`, nutrition: 'Protein at every meal, palm-size portion minimum.', win: `${sessions}/${sessions} sessions done, no soreness drama.` },
      { week: 2, title: 'Lock the routine', training: 'Same lifts, add one set or a little load.', nutrition: lose ? 'Swap one takeout meal for a simple home plate.' : 'Add one extra protein-rich meal.', win: 'Two weeks unbroken.' },
      { week: 3, title: 'Turn it up', training: 'Introduce a strength focus day and short conditioning finisher.', nutrition: 'Start a 3-day food log, no judgement.', win: 'First personal best.' },
      { week: 4, title: 'Check-in & adjust', training: 'Deload slightly, test your main lifts.', nutrition: 'Adjust calories from your real data.', win: 'Clear numbers for month two.' },
    ],
    projection: diff && lose ? `About ${(diff * 0.35).toFixed(1)} ${u} down in 12 weeks, the kind that stays off.` : 'Noticeable strength and energy within 4 weeks.',
    coachNote: a.failed.length ? `${a.failed[0]} didn't work because it wasn't built around you. This is. Grab a free call and I'll walk you through the full plan.` : `Grab a free call and I'll walk you through the full plan.`,
    leadSummary: `${a.name} (${a.age}) wants to ${a.goal.toLowerCase()}, ${a.experience.toLowerCase()}, trains ${a.days} at ${a.location.toLowerCase()}. Budget ${a.budget}, timeline ${a.timeline}${a.event ? `, deadline: ${a.event}` : ''}.`,
    objections: ['Price — compare to cost of another failed program', 'Time — plan fits ' + a.days.toLowerCase()],
    talkingPoints: [`Ask about ${a.failed[0] || 'past attempts'}`, `Confirm the ${a.timeline} timeline`],
    followups: [1, 2, 4, 7].map((day, i) => ({
      day,
      channel: a.whatsapp && i % 2 ? 'whatsapp' : 'email',
      subject: a.whatsapp && i % 2 ? '' : ['Your plan is waiting', 'Quick question', 'About ' + (a.event || 'your goal'), 'Last nudge from me'][i],
      message: [
        `Hey ${a.name}, your 4-week preview is still saved. Want the full version? Book a free 20-min call.`,
        `Still thinking about how to ${a.goal.toLowerCase()} on ${a.days.toLowerCase()} a week? That's exactly what we'd map on the call.`,
        `${a.failed[0] ? `${a.failed[0]} let you down before.` : 'Most plans fail in week 3.'} Here's why ours is different. 20 minutes, free.`,
        `Last one from me, ${a.name}. If now isn't the time, no stress. If it is, the calendar's open.`,
      ][i],
    })),
    model: 'fallback',
  };
}

// ---------- demo seed ----------
function seedLeads() {
  const now = Date.now();
  const H = 3600000;
  const mk = (o) => ({ id: uuid(), status: 'new', bookedAt: null, slot: null, ...o, ...scoreLead(o.answers) });
  const base = { unit: 'kg', event: '', whatsapp: '', failed: [] };
  const people = [
    {
      createdAt: now - 3 * H,
      answers: { ...base, name: 'Priya', email: 'priya.demo@example.com', whatsapp: '+44 7700 900123', goal: 'Lose fat', age: '25–34', currentWeight: 74, goalWeight: 66, experience: 'Beginner (under 1 year)', days: '4 days', location: 'Commercial gym', diet: 'Inconsistent', failed: ['Crash diets', 'Lost motivation'], timeline: '3 months', event: 'Wedding in March', budget: '$200–400/mo' },
      status: 'booked', slot: 'Thu · 6:30 PM',
      ai: { leadSummary: 'Priya is 3 months out from her wedding and wants ~8 kg off. She has cycled through crash diets and loses steam around week 3. Budget is solid and she already has a gym membership.', objections: ['“I always quit” — weekly check-ins and a coach who notices', 'Worried about losing too fast — show the 0.7%/week target'], talkingPoints: ['Congratulate on the wedding, ask the date', 'Ask what happened in week 3 last time'], headline: 'Priya’s wedding-ready 12 weeks' },
    },
    {
      createdAt: now - 9 * H,
      answers: { ...base, name: 'Marcus', email: 'marcus.demo@example.com', goal: 'Build muscle', age: '35–44', currentWeight: 82, goalWeight: 88, experience: 'Intermediate (1–3 years)', days: '3 days', location: 'Home, some equipment', diet: 'Pretty clean but stuck', failed: ['Generic online programs', 'No time'], timeline: '6 months', budget: '$100–200/mo' },
      ai: { leadSummary: 'Marcus trains at home 3x a week and has plateaued on generic programs. Diet is decent; likely under-eating protein. Time-poor dad, needs efficient sessions.', objections: ['“I can just find a program free” — he already tried that, ask how it went', 'Home equipment limits — show the dumbbell progression'], talkingPoints: ['Ask what equipment he has', 'Ask about his best training phase'], headline: 'Marcus’s home-gym growth phase' },
    },
    {
      createdAt: now - 26 * H,
      answers: { ...base, name: 'Elena', email: 'elena.demo@example.com', whatsapp: '+1 555 0142', goal: 'Get stronger', age: '45–54', currentWeight: 68, goalWeight: 65, experience: 'Never trained', days: '3 days', location: 'Commercial gym', diet: 'Already tracking', failed: ['Injuries', 'Never tried properly'], timeline: '8 weeks', event: 'Hiking trip in Peru', budget: '$400+/mo' },
      ai: { leadSummary: 'Elena has never lifted, had a past knee issue and is preparing for a Peru hiking trip in 8 weeks. Highest budget of the week, already tracks food. Wants to feel safe more than fast.', objections: ['Knee worries — show the regressions and step-up progression', '8 weeks feels short — set the trip as phase one'], talkingPoints: ['Ask about the knee history', 'Ask about the trek distance and altitude'], headline: 'Elena’s trail-strong 8 weeks' },
    },
    {
      createdAt: now - 50 * H,
      answers: { ...base, name: 'Tom', email: 'tom.demo@example.com', goal: 'Feel athletic & energized', age: '18–24', currentWeight: 70, goalWeight: null, experience: 'Beginner (under 1 year)', days: '2 days', location: 'Home, no equipment', diet: 'Mostly takeout', failed: [], timeline: 'No rush, I want it to last', budget: 'Under $100/mo' },
      ai: { leadSummary: 'Tom is a student with 2 days a week and no equipment. Low budget, no deadline. Good fit for a lower-tier app plan or content rather than 1:1.', objections: ['Budget — point to the group program'], talkingPoints: ['Ask what “athletic” means to him'], headline: 'Tom’s bodyweight reset' },
    },
    {
      createdAt: now - 74 * H,
      answers: { ...base, name: 'Aisha', email: 'aisha.demo@example.com', whatsapp: '+971 50 000 1234', goal: 'Lose fat', age: '35–44', currentWeight: 180, goalWeight: 155, unit: 'lb', experience: 'Intermediate (1–3 years)', days: '4 days', location: 'Mix of both', diet: 'Inconsistent', failed: ['Crash diets', 'No time', 'Lost motivation'], timeline: '3 months', budget: '$200–400/mo' },
      status: 'client', slot: 'Mon · 12:00 PM',
      ai: { leadSummary: 'Aisha travels for work and has done three crash diets. Wants 25 lb off; needs a plan that survives hotel weeks. Signed up after the call.', objections: ['Travel — hotel-room sessions'], talkingPoints: ['Ask about travel schedule'], headline: 'Aisha’s travel-proof cut' },
    },
  ];
  return people.map((p) => {
    const plan = fallbackPlan(p.answers);
    return mk({ ...p, ai: { ...plan, ...p.ai, model: 'demo' } });
  });
}

  const api = { scoreLead, fallbackPlan, seedLeads };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MomentumShared = api;
})(this);
