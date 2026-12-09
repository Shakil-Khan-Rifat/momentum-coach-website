// Transformation Assessment: quiz → Gemini plan preview → book a call.
(() => {
  const quiz = document.getElementById('quiz');
  const stage = quiz.querySelector('.quiz-stage');
  const bar = quiz.querySelector('.quiz-progress span');
  const count = quiz.querySelector('.quiz-count');
  const nav = quiz.querySelector('.quiz-nav');
  const btnBack = quiz.querySelector('[data-back]');
  const btnNext = quiz.querySelector('[data-next]');
  const modal = document.getElementById('booking');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  const STEPS = [
    { key: 'goal', type: 'single', label: 'Your goal', title: "What's the main goal?", help: 'Pick the one that matters most right now.',
      options: [['Lose fat', '🔥'], ['Build muscle', '💪'], ['Get stronger', '🏋️'], ['Feel athletic & energized', '⚡']] },
    { key: 'age', type: 'single', label: 'About you', title: 'How old are you?', help: 'Recovery and programming change with age. So does the plan.',
      options: [['18–24'], ['25–34'], ['35–44'], ['45–54'], ['55+']] },
    { key: 'weight', type: 'weight', label: 'Starting point', title: 'Where are you now?', help: 'Rough numbers are fine. Goal weight is optional.' },
    { key: 'experience', type: 'single', label: 'Experience', title: 'How long have you trained?',
      options: [['Never trained', '🌱'], ['Beginner (under 1 year)', '🚶'], ['Intermediate (1–3 years)', '🏃'], ['Advanced (3+ years)', '🏆']] },
    { key: 'days', type: 'single', label: 'Schedule', title: 'How many days a week can you train?', help: 'Be honest. A plan you can keep beats a perfect one you skip.',
      options: [['2 days'], ['3 days'], ['4 days'], ['5+ days']] },
    { key: 'location', type: 'single', label: 'Setup', title: 'Where will you train?',
      options: [['Commercial gym', '🏢'], ['Home, some equipment', '🏠'], ['Home, no equipment', '🧘'], ['Mix of both', '🔀']] },
    { key: 'diet', type: 'single', label: 'Food', title: 'How would you describe your eating right now?',
      options: [['Mostly takeout', '🥡'], ['Inconsistent', '🎢'], ['Pretty clean but stuck', '🥗'], ['Already tracking', '📊']] },
    { key: 'failed', type: 'multi', label: 'History', title: "What's gotten in the way before?", help: 'Select all that apply. This is the most important question.',
      options: [['Crash diets', '📉'], ['Generic online programs', '📄'], ['Lost motivation', '😮‍💨'], ['No time', '⏰'], ['Injuries', '🩹'], ['Never tried properly', '🤷']] },
    { key: 'timeline', type: 'single', label: 'Timeline', title: 'When do you want to see results?', extra: 'event',
      options: [['8 weeks'], ['3 months'], ['6 months'], ['No rush, I want it to last']] },
    { key: 'budget', type: 'single', label: 'Investment', title: 'What could you invest in coaching each month?', help: 'So I only suggest options that fit. No pressure.',
      options: [['Under $100/mo'], ['$100–200/mo'], ['$200–400/mo'], ['$400+/mo']] },
    { key: 'contact', type: 'contact', label: 'Last step', title: 'Where should I send your plan?', help: "Your plan appears on the next screen. I'll also email you a copy." },
  ];

  let i = 0, dir = 1, busy = false, leadId = null;
  const ans = { failed: [], unit: 'kg' };

  // ---------- open / close ----------
  document.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open-quiz]');
    if (open) {
      const r = open.getBoundingClientRect();
      quiz.style.setProperty('--ox', `${r.left + r.width / 2}px`);
      quiz.style.setProperty('--oy', `${r.top + r.height / 2}px`);
      openQuiz();
    }
    if (e.target.closest('[data-close-quiz]')) { e.preventDefault(); closeQuiz(); }
    if (e.target.closest('[data-close-modal]') || e.target === modal) modal.hidden = true;
  });
  function openQuiz() {
    quiz.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => requestAnimationFrame(() => quiz.classList.add('open')));
    if (!stage.children.length) { i = 0; render(); }
  }
  function closeQuiz() {
    quiz.classList.remove('open');
    document.body.style.overflow = '';
    setTimeout(() => { quiz.hidden = true; }, 700);
  }

  // ---------- render steps ----------
  function render() {
    const s = STEPS[i];
    bar.style.transform = `scaleX(${i / STEPS.length})`;
    count.textContent = `${String(i + 1).padStart(2, '0')} / ${STEPS.length}`;
    nav.classList.remove('hidden');
    btnBack.style.visibility = i === 0 ? 'hidden' : '';
    btnNext.innerHTML = i === STEPS.length - 1 ? 'Build my plan <span class="arr">→</span>' : 'Continue <span class="arr">→</span>';

    let body = '';
    if (s.type === 'single' || s.type === 'multi') {
      const cur = s.type === 'multi' ? ans[s.key] : [ans[s.key]];
      body = `<div class="opts" role="${s.type === 'multi' ? 'group' : 'radiogroup'}">${s.options.map(([v, ico], n) => `
        <button type="button" class="opt${cur.includes(v) ? ' on' : ''}" data-v="${esc(v)}" style="--i:${n}" role="${s.type === 'multi' ? 'checkbox' : 'radio'}" aria-checked="${cur.includes(v)}">
          <span class="key">${String.fromCharCode(65 + n)}</span>${ico ? `<span class="ico">${ico}</span>` : ''}<span>${esc(v)}</span>
        </button>`).join('')}</div>`;
      if (s.extra === 'event') body += `<div class="field" style="margin-top:22px"><label for="q-event">Any deadline or event? (optional)</label><input id="q-event" placeholder="e.g. Wedding in June, beach trip, first 10K" maxlength="120" value="${esc(ans.event || '')}"></div>`;
    } else if (s.type === 'weight') {
      body = `<div class="unit-toggle" role="group" aria-label="Units"><button type="button" data-unit="kg" class="${ans.unit === 'kg' ? 'on' : ''}">kg</button><button type="button" data-unit="lb" class="${ans.unit === 'lb' ? 'on' : ''}">lb</button></div>
        <div class="fields two">
          <div class="field"><label for="q-cw">Current weight (<span class="u">${ans.unit}</span>)</label><input id="q-cw" type="number" inputmode="decimal" placeholder="${ans.unit === 'kg' ? '78' : '172'}" value="${ans.currentWeight ?? ''}"></div>
          <div class="field"><label for="q-gw">Goal weight (<span class="u">${ans.unit}</span>)</label><input id="q-gw" type="number" inputmode="decimal" placeholder="optional" value="${ans.goalWeight ?? ''}"></div>
        </div>`;
    } else if (s.type === 'contact') {
      body = `<div class="fields">
          <div class="field"><label for="q-name">First name</label><input id="q-name" autocomplete="given-name" maxlength="60" placeholder="Alex" value="${esc(ans.name || '')}"></div>
          <div class="field"><label for="q-email">Email</label><input id="q-email" type="email" autocomplete="email" maxlength="120" placeholder="alex@email.com" value="${esc(ans.email || '')}"></div>
          <div class="field"><label for="q-wa">WhatsApp (optional, for quick check-ins)</label><input id="q-wa" type="tel" autocomplete="tel" maxlength="30" placeholder="+1 555 000 0000" value="${esc(ans.whatsapp || '')}"></div>
        </div>
        <p class="consent">By continuing you agree to receive your plan and a few follow-up messages from Momentum Coaching. Unsubscribe anytime.</p>`;
    }

    swap(`<div class="qstep"><p class="q-label">${esc(s.label)}</p><h3 class="q-title">${esc(s.title)}</h3>${s.help ? `<p class="q-help">${esc(s.help)}</p>` : '<div style="height:20px"></div>'}${body}<p class="q-error" role="alert"></p></div>`);
    const first = stage.querySelector('.qstep:last-child input');
    if (first && matchMedia('(hover: hover)').matches) setTimeout(() => first.focus(), 350);
  }

  function swap(html) {
    const old = stage.querySelector('.qstep:not(.leave)');
    if (old) {
      old.classList.add('leave'); if (dir < 0) old.classList.add('back');
      setTimeout(() => old.remove(), 450);
    }
    stage.insertAdjacentHTML('beforeend', html);
    const nu = stage.lastElementChild;
    nu.classList.add('enter'); if (dir < 0) nu.classList.add('back');
    stage.scrollTop = 0;
  }

  // ---------- interactions ----------
  stage.addEventListener('click', (e) => {
    const opt = e.target.closest('.opt');
    const unit = e.target.closest('[data-unit]');
    if (opt) {
      const s = STEPS[i], v = opt.dataset.v;
      if (s.type === 'multi') {
        const set = ans[s.key];
        set.includes(v) ? set.splice(set.indexOf(v), 1) : set.push(v);
        opt.classList.toggle('on'); opt.setAttribute('aria-checked', opt.classList.contains('on'));
      } else {
        ans[s.key] = v;
        stage.querySelectorAll('.qstep:last-child .opt').forEach((o) => { o.classList.toggle('on', o === opt); o.setAttribute('aria-checked', o === opt); });
        if (!s.extra) setTimeout(next, 320); // auto-advance single choice
      }
    }
    if (unit) {
      ans.unit = unit.dataset.unit;
      stage.querySelectorAll('[data-unit]').forEach((b) => b.classList.toggle('on', b === unit));
      stage.querySelectorAll('.u').forEach((u) => { u.textContent = ans.unit; });
    }
  });

  quiz.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { modal.hidden ? closeQuiz() : (modal.hidden = true); return; }
    if (e.target.tagName === 'INPUT') { if (e.key === 'Enter') next(); return; }
    const opts = [...stage.querySelectorAll('.qstep:last-child .opt')];
    const n = e.key.toUpperCase().charCodeAt(0) - 65;
    if (e.key.length === 1 && opts[n]) opts[n].click();
    if (e.key === 'Enter' && !e.target.closest('button')) next();
  });

  btnNext.addEventListener('click', next);
  btnBack.addEventListener('click', () => { if (i > 0 && !busy) { dir = -1; i--; render(); } });

  function collect() {
    const s = STEPS[i], q = (id) => stage.querySelector(`.qstep:last-child #${id}`);
    const err = (m) => { const el = stage.querySelector('.qstep:last-child .q-error'); el.textContent = m; el.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 250 }); return false; };
    if (s.type === 'single') {
      if (s.extra === 'event') ans.event = q('q-event').value.trim();
      return ans[s.key] ? true : err('Pick one to continue');
    }
    if (s.type === 'multi') return true;
    if (s.type === 'weight') {
      const cw = parseFloat(q('q-cw').value), gw = parseFloat(q('q-gw').value);
      if (!(cw > 25 && cw < 700)) return err('Add your current weight (a rough number is fine)');
      ans.currentWeight = cw; ans.goalWeight = gw > 25 && gw < 700 ? gw : null;
      return true;
    }
    if (s.type === 'contact') {
      ans.name = q('q-name').value.trim(); ans.email = q('q-email').value.trim(); ans.whatsapp = q('q-wa').value.trim();
      if (!ans.name) return err('What should I call you?');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ans.email)) return err('That email looks off');
      return true;
    }
    return true;
  }

  function next() {
    if (busy || !collect()) return;
    dir = 1;
    if (i < STEPS.length - 1) { i++; render(); return; }
    submit();
  }

  // ---------- submit → analyze → result ----------
  async function submit() {
    busy = true;
    bar.style.transform = 'scaleX(1)';
    count.textContent = 'AI';
    nav.classList.add('hidden');
    const lines = [
      `Reading your goal: ${ans.goal.toLowerCase()}`,
      `Fitting training into ${ans.days.toLowerCase()} a week`,
      ans.failed.length ? `Planning around: ${ans.failed[0].toLowerCase()}` : 'Picking your first habits',
      'Writing your first 4 weeks',
    ];
    swap(`<div class="qstep analyzing"><div class="orb"><i></i><i></i><i></i><b></b></div>
      <h3 class="q-title">Building your plan, ${esc(ans.name)}</h3>
      <p class="q-help">Jordan's AI assistant is reading your answers.</p>
      <ul class="checks">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>`);
    const items = [...stage.querySelectorAll('.qstep:last-child .checks li')];
    const ticker = (async () => { for (const li of items.slice(0, -1)) { await wait(1100); li.classList.add('done'); } })();

    let data;
    try {
      const r = await fetch('/api/assess', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ans) });
      data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Something went wrong');
    } catch (e) {
      busy = false;
      nav.classList.remove('hidden');
      swap(`<div class="qstep"><p class="q-label">Hmm</p><h3 class="q-title">That didn't go through</h3><p class="q-help">${esc(e.message)}</p><button class="btn btn-volt" data-retry>Try again</button></div>`);
      stage.querySelector('[data-retry]').onclick = () => { i = STEPS.length - 1; render(); };
      return;
    }
    await ticker;
    items.at(-1).classList.add('done');
    await wait(500);
    leadId = data.id;
    showPlan(data);
    busy = false;
  }

  function showPlan({ name, plan, aiPowered }) {
    const w = plan.weeks;
    swap(`<div class="qstep result">
      <div class="result-head">
        <span class="ai-pill">${aiPowered ? '✦ WRITTEN FOR YOU BY AI · REVIEWED BY JORDAN' : '✦ YOUR PERSONAL PLAN'}</span>
        <h3 class="q-title">${esc(plan.headline)}</h3>
        <p class="intro-text" data-type="${esc(plan.intro)}"><span class="caret"></span></p>
      </div>
      <div class="weeks">${w.map((wk, n) => `
        <article class="week${n ? ' locked' : ''}" style="--i:${n + 2}">
          <div class="week-top"><span class="week-n">${n + 1}</span><h4>${esc(wk.title)}</h4></div>
          <dl><div><dt>Training</dt><dd>${esc(wk.training)}</dd></div><div><dt>Nutrition</dt><dd>${esc(wk.nutrition)}</dd></div><div><dt>Win by Sunday</dt><dd>${esc(wk.win)}</dd></div></dl>
        </article>`).join('')}
      </div>
      <div class="projection"><span>📈</span><div><small class="mono" style="color:var(--mute)">REALISTIC PROJECTION</small><br><b>${esc(plan.projection)}</b></div></div>
      <div class="coach-note"><span class="avatar">JR</span><div><p>${esc(plan.coachNote)}</p><small>— Jordan, head coach</small></div></div>
      <div class="result-cta">
        <button class="btn btn-volt btn-xl magnetic" data-book>Unlock my full plan: book a free call <span class="arr">→</span></button>
        <p>20 minutes · free · no pressure. Weeks 2–4 are unlocked on the call.</p>
      </div>
    </div>`);
    count.textContent = 'DONE';
    const intro = stage.querySelector('.qstep:last-child .intro-text');
    typeText(intro, intro.dataset.type);
    stage.querySelector('[data-book]').onclick = openBooking;
    confetti(60);
  }

  async function typeText(el, text) {
    const caret = el.querySelector('.caret');
    const node = document.createTextNode('');
    el.insertBefore(node, caret);
    for (let k = 0; k < text.length; k += 2) { node.textContent = text.slice(0, k + 2); await wait(14); }
    setTimeout(() => caret.remove(), 1200);
  }

  // ---------- booking ----------
  let pick = { day: null, time: null };
  function openBooking() {
    modal.hidden = false;
    const card = modal.querySelector('.modal-card');
    if (card.dataset.done) return;
    const days = [];
    const d = new Date();
    while (days.length < 5) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0) days.push(new Date(d)); }
    const fmt = (x, o) => x.toLocaleDateString(undefined, o);
    modal.querySelector('.days').innerHTML = days.map((x, n) => `<button class="day" data-day="${fmt(x, { weekday: 'short' })} ${fmt(x, { month: 'short', day: 'numeric' })}" style="--i:${n}"><small>${fmt(x, { weekday: 'short' })}</small><b>${x.getDate()}</b></button>`).join('');
    modal.querySelector('.days').onclick = (e) => {
      const b = e.target.closest('.day'); if (!b) return;
      modal.querySelectorAll('.day').forEach((x) => x.classList.toggle('on', x === b));
      pick = { day: b.dataset.day, time: null };
      const times = ['8:00 AM', '9:30 AM', '11:00 AM', '12:30 PM', '3:00 PM', '4:30 PM', '6:00 PM', '6:30 PM', '7:30 PM'];
      const seed = b.dataset.day.length + b.textContent.charCodeAt(1);
      modal.querySelector('.slots').innerHTML = times.map((t, n) => `<button class="slot${(n * 7 + seed) % 4 === 0 ? ' taken' : ''}" style="--i:${n}" data-t="${t}">${t}</button>`).join('');
      modal.querySelector('[data-confirm-book]').disabled = true;
    };
    modal.querySelector('.slots').onclick = (e) => {
      const b = e.target.closest('.slot'); if (!b) return;
      modal.querySelectorAll('.slot').forEach((x) => x.classList.toggle('on', x === b));
      pick.time = b.dataset.t;
      modal.querySelector('[data-confirm-book]').disabled = false;
    };
    modal.querySelector('.days .day').click();
    modal.querySelector('[data-confirm-book]').onclick = confirmBooking;
  }
  async function confirmBooking() {
    const slot = `${pick.day} · ${pick.time}`;
    const btn = modal.querySelector('[data-confirm-book]');
    btn.disabled = true; btn.textContent = 'Booking…';
    try { await fetch('/api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: leadId, slot }) }); } catch { /* demo: still confirm */ }
    const card = modal.querySelector('.modal-card');
    card.dataset.done = '1';
    card.innerHTML = `<div class="booked">
      <svg class="big-check" viewBox="0 0 110 110"><circle cx="55" cy="55" r="52"/><path d="M33 57l15 15 30-32"/></svg>
      <p class="kicker">You're booked</p><h3 class="h3">See you ${esc(slot)}</h3>
      <p style="color:var(--mute)">A calendar invite and your plan are on the way to <b style="color:var(--bone)">${esc(ans.email)}</b>. Come with questions. Jordan will have read every answer.</p>
      <button class="btn btn-ghost" data-close-modal style="margin-top:12px">Back to my plan</button></div>`;
    const cta = stage.querySelector('[data-book]');
    if (cta) { cta.outerHTML = `<span class="ai-pill" style="font-size:14px">✓ CALL BOOKED · ${esc(slot.toUpperCase())}</span>`; }
    confetti(160);
  }

  // ---------- confetti ----------
  function confetti(n) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = document.createElement('canvas');
    c.className = 'confetti'; c.width = innerWidth; c.height = innerHeight;
    document.body.appendChild(c);
    const ctx = c.getContext('2d');
    const colors = ['#d4ff3a', '#ff5a2e', '#6ad7ff', '#f3efe7'];
    const ps = Array.from({ length: n }, () => ({
      x: innerWidth / 2 + (Math.random() - 0.5) * 200, y: innerHeight * 0.55,
      vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 18 - 6, s: Math.random() * 8 + 5,
      r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[(Math.random() * 4) | 0],
    }));
    let f = 0;
    (function draw() {
      ctx.clearRect(0, 0, c.width, c.height);
      ps.forEach((p) => {
        p.vy += 0.45; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
      });
      if (++f < 160) requestAnimationFrame(draw); else c.remove();
    })();
  }
})();
