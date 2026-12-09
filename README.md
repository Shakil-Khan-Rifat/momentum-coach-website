# Momentum Coaching — AI Transformation Assessment demo

A demo website for online fitness coaches that turns visitors into booked sales calls. Instead of a "Contact me" button, visitors take a 10-question assessment and instantly get a personal 4-week plan preview written by Gemini in the coach's voice, then book a free call.

No dependencies and no build step. Needs Node.js 18+.

```
cp .env.example .env   # add your GEMINI_API_KEY
node server.js
```

- Website: http://localhost:5193
- Coach dashboard: http://localhost:5193/dashboard (password from `DASHBOARD_PASSWORD`, default `coach123`)

## What's in it

**Website**: letter-by-letter hero headline, live heart-rate panel with progress rings and 3D tilt, floating stat chips, two-way tilted marquee, scroll-progress bar, magnetic buttons, custom cursor, spotlight cards, sticky method section with scroll-driven progress, count-up stats, testimonials, pricing, FAQ. Ink / volt-lime / ember colour scheme with Anton + Manrope type.

**Assessment** (opens as a circular-reveal overlay): goal, age, weight (kg/lb), experience, days per week, training setup, diet, what failed before, timeline + deadline, budget, contact. Keyboard shortcuts (A–F, Enter). Then an animated "building your plan" screen, the AI plan (week 1 in full, weeks 2–4 blurred as a teaser, realistic projection, coach note) and a booking calendar with confetti.

**Coach dashboard**: KPIs, hot/warm/cold filter, search, and a lead drawer with the AI briefing, call openers, likely objections, all answers, and the 4-message email/WhatsApp follow-up sequence (each message references the lead's own answers; it stops when they book).

## How the AI works

`server.js` calls Gemini (`GEMINI_MODEL`, default `gemini-3.5-flash`, falls back to `gemini-3.5-flash-lite`) with a JSON schema, so one call returns the visitor's plan, the coach briefing and the follow-up messages. The key stays on the server. Scoring, the template plan and the sample leads live in `public/shared.js`, used by both the server and the static build. If Gemini is unreachable a template plan is used so the funnel never breaks. The lead score is rule-based (budget, timeline, deadline, schedule, WhatsApp given, past failures) so coaches can trust it.

Assessments are rate-limited to 6 per IP per 10 minutes. Leads are stored in `data/leads.json` (gitignored), seeded with 5 sample leads on first run.

## Static demo (GitHub Pages)

Live demo: https://shakil-khan-rifat.github.io/momentum-coach-website/

The `gh-pages` branch holds the contents of `public/`; GitHub Pages serves it. To update it from the monorepo: `git subtree split --prefix=momentum-coach/public HEAD` and push the result to `gh-pages`. With no server behind it, `public/api.js` answers the same calls in the browser: the assessment uses the template plan instead of Gemini, and leads are kept in the visitor's own browser (localStorage), so the dashboard opens without a password and shows a "demo mode" note. Everything else, animations, quiz, booking, scoring and follow-up timeline, works the same. The Gemini key is never put in the static site.

## Demo limits

Follow-up messages are generated and shown on a schedule in the dashboard but not actually sent; booking is stored but no calendar invite goes out. Wire in an email/WhatsApp provider and Cal.com/Calendly to go live.
