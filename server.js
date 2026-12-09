// Momentum Coaching — AI Transformation Assessment demo. Zero dependencies: `node server.js`.
// The Gemini key lives only in .env on the server; the browser never sees it.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { scoreLead, fallbackPlan, seedLeads } = require('./public/shared.js');

// ---------- config ----------
(function loadEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
})();

const PORT = Number(process.env.PORT) || 5193;
const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
const MODELS = [...new Set([process.env.GEMINI_MODEL || 'gemini-3.5-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'])];
const DASH_PASS = process.env.DASHBOARD_PASSWORD || 'coach123';
const PUBLIC = path.join(__dirname, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const LEADS_FILE = path.join(DATA_DIR, 'leads.json');

const COACH = {
  name: 'Jordan Reyes',
  brand: 'Momentum Coaching',
  voice: 'direct, warm, a little playful, zero fluff. Talks like a coach texting a client: short sentences, concrete numbers, no corporate language, no emojis overload (one at most).',
};

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp',
};

// ---------- storage ----------
function loadLeads() {
  try { return JSON.parse(fs.readFileSync(LEADS_FILE, 'utf8')); } catch { return null; }
}
function saveLeads(leads) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = LEADS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(leads, null, 2));
  fs.renameSync(tmp, LEADS_FILE);
}
function getLeads() {
  let leads = loadLeads();
  if (!leads) { leads = seedLeads(); saveLeads(leads); }
  return leads;
}

// ---------- helpers ----------
function send(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(data));
}
const fail = (res, status, error) => send(res, status, { error });
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const ipOf = (req) => (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 64 * 1024) { reject(Object.assign(new Error('Too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}
function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

const sessions = new Map();
const isCoach = (req) => {
  const t = parseCookies(req).mc_coach;
  const exp = t && sessions.get(t);
  return Boolean(exp && exp > Date.now());
};

// Simple per-IP rate limit so nobody burns the Gemini quota.
const hits = new Map();
function limited(ip, max = 6, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  list.push(now); hits.set(ip, list);
  return list.length > max;
}

// ---------- answers ----------
const CHOICES = {
  goal: ['Lose fat', 'Build muscle', 'Get stronger', 'Feel athletic & energized'],
  age: ['18–24', '25–34', '35–44', '45–54', '55+'],
  experience: ['Never trained', 'Beginner (under 1 year)', 'Intermediate (1–3 years)', 'Advanced (3+ years)'],
  days: ['2 days', '3 days', '4 days', '5+ days'],
  location: ['Commercial gym', 'Home, some equipment', 'Home, no equipment', 'Mix of both'],
  diet: ['Mostly takeout', 'Inconsistent', 'Pretty clean but stuck', 'Already tracking'],
  timeline: ['8 weeks', '3 months', '6 months', 'No rush, I want it to last'],
  budget: ['Under $100/mo', '$100–200/mo', '$200–400/mo', '$400+/mo'],
};
const FAILED = ['Crash diets', 'Generic online programs', 'Lost motivation', 'No time', 'Injuries', 'Never tried properly'];

function cleanAnswers(b) {
  const pick = (k) => (CHOICES[k].includes(b[k]) ? b[k] : '');
  const a = {};
  for (const k of Object.keys(CHOICES)) a[k] = pick(k);
  a.failed = Array.isArray(b.failed) ? b.failed.filter((x) => FAILED.includes(x)) : [];
  a.unit = b.unit === 'lb' ? 'lb' : 'kg';
  const w = (v) => { const n = Number(v); return Number.isFinite(n) && n > 25 && n < 700 ? Math.round(n * 10) / 10 : null; };
  a.currentWeight = w(b.currentWeight);
  a.goalWeight = w(b.goalWeight);
  a.event = str(b.event, 120);
  a.name = str(b.name, 60);
  a.email = str(b.email, 120);
  a.whatsapp = str(b.whatsapp, 30);
  return a;
}
function validate(a) {
  const missing = ['goal', 'age', 'experience', 'days', 'location', 'diet', 'timeline', 'budget'].filter((k) => !a[k]);
  if (missing.length) return `Missing answers: ${missing.join(', ')}`;
  if (!a.name) return 'Please add your first name';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email)) return 'Please add a valid email';
  return null;
}


// ---------- Gemini ----------
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    headline: { type: 'STRING', description: 'Punchy plan title, max 8 words, personalized' },
    intro: { type: 'STRING', description: '2-3 sentences to the visitor in the coach voice, reflecting their answers back' },
    weeks: {
      type: 'ARRAY', minItems: 4, maxItems: 4,
      items: {
        type: 'OBJECT',
        properties: {
          week: { type: 'INTEGER' },
          title: { type: 'STRING', description: '2-4 words' },
          training: { type: 'STRING', description: 'One sentence: sessions, split, key lifts or movements' },
          nutrition: { type: 'STRING', description: 'One sentence: one concrete nutrition habit' },
          win: { type: 'STRING', description: 'The measurable win by end of the week' },
        },
        required: ['week', 'title', 'training', 'nutrition', 'win'],
      },
    },
    projection: { type: 'STRING', description: 'Realistic, non-hyped projection, e.g. "~3-4 kg down in 12 weeks"' },
    coachNote: { type: 'STRING', description: '1-2 sentences that address what failed before, ends by inviting them to the free call' },
    leadSummary: { type: 'STRING', description: 'For the COACH, third person: 2-3 sentence briefing before the sales call' },
    objections: { type: 'ARRAY', items: { type: 'STRING' }, description: '2-3 likely objections on the call, each with a one-line counter after a dash' },
    talkingPoints: { type: 'ARRAY', items: { type: 'STRING' }, description: '2-3 things the coach should open the call with' },
    followups: {
      type: 'ARRAY', minItems: 4, maxItems: 4,
      items: {
        type: 'OBJECT',
        properties: {
          day: { type: 'INTEGER', description: 'Days after the assessment: 1, 2, 4, 7' },
          channel: { type: 'STRING', enum: ['email', 'whatsapp'] },
          subject: { type: 'STRING', description: 'Email subject or empty for WhatsApp' },
          message: { type: 'STRING', description: 'The message, 2-4 short sentences, references their own answers' },
        },
        required: ['day', 'channel', 'subject', 'message'],
      },
    },
  },
  required: ['headline', 'intro', 'weeks', 'projection', 'coachNote', 'leadSummary', 'objections', 'talkingPoints', 'followups'],
};

function prompt(a) {
  const weights = a.currentWeight
    ? `${a.currentWeight} ${a.unit}${a.goalWeight ? ` → goal ${a.goalWeight} ${a.unit}` : ''}`
    : 'not shared';
  return `A visitor just finished the Transformation Assessment on ${COACH.brand}'s website.

Their answers:
- First name: ${a.name}
- Main goal: ${a.goal}
- Age: ${a.age}
- Weight: ${weights}
- Training experience: ${a.experience}
- Days per week available: ${a.days}
- Trains at: ${a.location}
- Diet right now: ${a.diet}
- What failed before: ${a.failed.join(', ') || 'nothing listed'}
- Wants results in: ${a.timeline}
- Event / deadline: ${a.event || 'none'}
- Monthly budget for coaching: ${a.budget}
- Gave WhatsApp number: ${a.whatsapp ? 'yes' : 'no'}

Write their personalized 4-week plan preview. Week 1 should be specific and genuinely useful; weeks 2-4 can be shorter teasers. Use their units (${a.unit}). Be realistic about results: fat loss 0.5-1% bodyweight per week, muscle gain is slow. Never give medical advice. If they gave no WhatsApp number, every follow-up channel must be "email". If they did, mix email and whatsapp. Follow-ups go to people who did not book a call yet; each must mention something specific from their answers (e.g. their deadline, their goal weight, what failed before) and end with a soft nudge to book the free call.`;
}

async function callGemini(a) {
  if (!GEMINI_KEY) throw new Error('No GEMINI_API_KEY set');
  const body = {
    systemInstruction: { parts: [{ text: `You are ${COACH.name}, head coach at ${COACH.brand}, an online fitness coaching business. Voice: ${COACH.voice} You write in first person to the visitor, except fields marked "for the COACH".` }] },
    contents: [{ role: 'user', parts: [{ text: prompt(a) }] }],
    generationConfig: { temperature: 0.85, responseMimeType: 'application/json', responseSchema: SCHEMA },
  };
  let lastErr;
  for (const model of MODELS) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(45000),
      });
      const json = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`${model}: ${r.status} ${json.error?.message || ''}`.trim());
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      const out = JSON.parse(text);
      if (!Array.isArray(out.weeks) || out.weeks.length < 4) throw new Error(`${model}: incomplete plan`);
      return { ...out, model };
    } catch (e) { lastErr = e; console.warn('[gemini]', e.message); }
  }
  throw lastErr;
}


// ---------- API ----------
const publicPlan = (ai) => ({
  headline: ai.headline, intro: ai.intro, weeks: ai.weeks, projection: ai.projection, coachNote: ai.coachNote,
});

async function api(req, res, url) {
  const p = url.pathname, m = req.method;

  if (p === '/api/assess' && m === 'POST') {
    if (limited(ipOf(req))) return fail(res, 429, 'Too many assessments from this connection. Try again in a few minutes.');
    const a = cleanAnswers(await readBody(req));
    const err = validate(a);
    if (err) return fail(res, 400, err);
    let ai;
    try { ai = await callGemini(a); } catch { ai = fallbackPlan(a); }
    const lead = { id: crypto.randomUUID(), createdAt: Date.now(), status: 'new', bookedAt: null, slot: null, answers: a, ai, ...scoreLead(a) };
    const leads = getLeads();
    leads.unshift(lead);
    saveLeads(leads.slice(0, 500));
    return send(res, 200, { id: lead.id, name: a.name, plan: publicPlan(ai), aiPowered: ai.model !== 'fallback' });
  }

  if (p === '/api/book' && m === 'POST') {
    const b = await readBody(req);
    const leads = getLeads();
    const lead = leads.find((l) => l.id === str(b.id, 60));
    if (!lead) return fail(res, 404, 'Assessment not found');
    lead.slot = str(b.slot, 40) || 'TBD';
    lead.status = 'booked';
    lead.bookedAt = Date.now();
    saveLeads(leads);
    return send(res, 200, { ok: true, slot: lead.slot });
  }

  if (p === '/api/login' && m === 'POST') {
    const b = await readBody(req);
    const ok = crypto.timingSafeEqual(
      crypto.createHash('sha256').update(str(b.password, 200)).digest(),
      crypto.createHash('sha256').update(DASH_PASS).digest(),
    );
    if (!ok) return fail(res, 401, 'Wrong password');
    const t = crypto.randomBytes(24).toString('hex');
    sessions.set(t, Date.now() + 7 * 86400000);
    return send(res, 200, { ok: true }, { 'Set-Cookie': `mc_coach=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800` });
  }

  if (p.startsWith('/api/leads')) {
    if (!isCoach(req)) return fail(res, 401, 'Sign in first');
    const leads = getLeads();
    if (p === '/api/leads' && m === 'GET') return send(res, 200, { leads, demoPassword: DASH_PASS === 'coach123' });
    const id = p.split('/')[3];
    const lead = leads.find((l) => l.id === id);
    if (!lead) return fail(res, 404, 'Lead not found');
    if (m === 'PATCH') {
      const b = await readBody(req);
      if (['new', 'booked', 'client', 'lost'].includes(b.status)) lead.status = b.status;
      saveLeads(leads);
      return send(res, 200, lead);
    }
    if (m === 'DELETE') {
      saveLeads(leads.filter((l) => l.id !== id));
      return send(res, 200, { ok: true });
    }
  }

  return fail(res, 404, 'Not found');
}

// ---------- static ----------
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  if (rel === '/dashboard') rel = '/dashboard.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    serveStatic(req, res, url);
  } catch (e) {
    console.error(e);
    fail(res, e.status || 500, e.status ? e.message : 'Something went wrong');
  }
}).listen(PORT, () => {
  console.log(`Momentum Coaching → http://localhost:${PORT}`);
  console.log(`Coach dashboard  → http://localhost:${PORT}/dashboard`);
  if (!GEMINI_KEY) console.log('No GEMINI_API_KEY: plans use the built-in fallback.');
});
