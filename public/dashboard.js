// Coach lead dashboard.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hue = (s) => [...String(s)].reduce((a, c) => a + c.charCodeAt(0) * 37, 0) % 360;
  const ago = (t) => {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 60) return `${Math.max(1, m)}m ago`;
    if (m < 1440) return `${Math.round(m / 60)}h ago`;
    return `${Math.round(m / 1440)}d ago`;
  };
  const STATUS = { new: 'New', booked: 'Call booked', client: 'Client', lost: 'Not a fit' };
  let leads = [], filter = 'all', q = '';

  const ring = (score, tier, size = 46) => `<div class="score-ring tier-${tier}" style="--s:${score};--sc:var(--${tier === 'hot' ? 'ember' : tier === 'warm' ? 'warm' : 'sky'})">
    <svg viewBox="0 0 46 46"><circle class="bg" cx="23" cy="23" r="18"/><circle class="fg" cx="23" cy="23" r="18"/></svg><b>${score}</b></div>`;
  document.documentElement.style.setProperty('--warm', '#ffc53d');

  async function load() {
    const r = await fetch('/api/leads');
    if (r.status === 401) { $('#login').hidden = false; $('#app').hidden = true; return; }
    const data = await r.json();
    leads = data.leads;
    $('#login').hidden = true; $('#app').hidden = false;
    renderKpis(); renderList(); moveInk();
  }

  // login
  $('.login-card').addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: $('#pw').value }) });
    if (!r.ok) { $('.login .q-error').textContent = 'Wrong password'; return; }
    load();
  });

  function countUp(el, to) {
    const t0 = performance.now();
    const tick = (t) => { const p = Math.min(1, (t - t0) / 900); el.textContent = Math.round(to * (1 - (1 - p) ** 3)); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  function renderKpis() {
    const k = (n) => $(`[data-k="${n}"]`);
    const booked = leads.filter((l) => ['booked', 'client'].includes(l.status)).length;
    const clients = leads.filter((l) => l.status === 'client').length;
    countUp(k('total'), leads.length);
    countUp(k('hot'), leads.filter((l) => l.tier === 'hot').length);
    countUp(k('booked'), booked);
    countUp(k('clients'), clients);
    countUp(k('week'), leads.filter((l) => Date.now() - l.createdAt < 7 * 864e5).length);
    k('bookRate').textContent = leads.length ? `${Math.round((booked / leads.length) * 100)}% of leads` : '';
    k('pipeline').textContent = `$${(clients * 249).toLocaleString()}/mo recurring`;
  }

  function visible() {
    return leads.filter((l) => {
      if (filter === 'booked' && !['booked', 'client'].includes(l.status)) return false;
      if (['hot', 'warm', 'cold'].includes(filter) && l.tier !== filter) return false;
      if (q && !`${l.answers.name} ${l.answers.goal} ${l.answers.email}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }
  function renderList() {
    const list = visible();
    $('.lead-list').innerHTML = list.length ? list.map((l, i) => {
      const a = l.answers;
      return `<button class="lead" data-id="${l.id}" style="--i:${i}">
        <span class="avatar" style="--h:${hue(a.name)}">${esc(a.name.slice(0, 2).toUpperCase())}</span>
        <span class="lead-name"><b>${esc(a.name)}</b><small>${ago(l.createdAt)} · ${esc(a.age)}</small></span>
        <span class="lead-goal"><span>${esc(a.goal)}${a.event ? ` · ${esc(a.event)}` : ''}</span><small>${esc(a.budget)} · ${esc(a.timeline)}</small></span>
        <span class="status ${l.status}">${STATUS[l.status]}${l.slot && l.status === 'booked' ? ` · ${esc(l.slot)}` : ''}</span>
        <span class="score">${ring(l.score, l.tier)}<span class="tier ${l.tier}">${l.tier}</span></span>
      </button>`;
    }).join('') : `<div class="empty">No leads match. Share the assessment link to fill this up.</div>`;
  }

  // tabs
  const moveInk = () => {
    const on = $('.tabs .on'), ink = $('.tab-ink');
    ink.style.width = `${on.offsetWidth}px`;
    ink.style.transform = `translateX(${on.offsetLeft}px)`;
  };
  $('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
    filter = b.dataset.f; moveInk(); renderList();
  });
  addEventListener('resize', moveInk);
  $('.search').addEventListener('input', (e) => { q = e.target.value.toLowerCase().trim(); renderList(); });
  $('[data-refresh]').addEventListener('click', load);

  // drawer
  const drawer = $('.drawer'), bg = $('.drawer-bg');
  $('.lead-list').addEventListener('click', (e) => { const b = e.target.closest('.lead'); if (b) openLead(b.dataset.id); });
  const close = () => { drawer.hidden = true; bg.hidden = true; };
  bg.addEventListener('click', close);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  function openLead(id) {
    const l = leads.find((x) => x.id === id); if (!l) return;
    const a = l.answers, ai = l.ai || {};
    const hoursOld = (Date.now() - l.createdAt) / 36e5;
    const stopped = ['booked', 'client', 'lost'].includes(l.status);
    const w = a.currentWeight ? `${a.currentWeight}${a.unit}${a.goalWeight ? ` → ${a.goalWeight}${a.unit}` : ''}` : '—';
    drawer.innerHTML = `
      <button class="quiz-close" aria-label="Close">✕</button>
      <div class="d-head"><span class="avatar" style="--h:${hue(a.name)}">${esc(a.name.slice(0, 2).toUpperCase())}</span>
        <div><h2>${esc(a.name)}</h2><p>${esc(a.email)}${a.whatsapp ? ` · ${esc(a.whatsapp)}` : ''}<br>Assessment ${ago(l.createdAt)}${l.slot ? ` · Call: ${esc(l.slot)}` : ''}</p></div></div>
      <div class="d-score">${ring(l.score, l.tier, 74)}<div><span class="tier ${l.tier}">${l.tier} lead</span><p style="margin:8px 0 0;color:var(--mute);font-size:14px">${esc(ai.headline || '')}</p></div></div>
      <div class="d-actions">${Object.entries(STATUS).map(([k, v]) => `<button data-st="${k}" class="${l.status === k ? 'on' : ''}">${v}</button>`).join('')}</div>
      <section class="d-sec" style="--i:0"><h3>✦ AI briefing</h3><div class="ai-sum">${esc(ai.leadSummary)}</div></section>
      ${ai.talkingPoints?.length ? `<section class="d-sec" style="--i:1"><h3>Open the call with</h3><ul class="bullets talk">${ai.talkingPoints.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''}
      ${ai.objections?.length ? `<section class="d-sec" style="--i:2"><h3>Likely objections</h3><ul class="bullets">${ai.objections.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''}
      <section class="d-sec" style="--i:3"><h3>Their answers</h3><dl class="answers">
        <div><dt>Goal</dt><dd>${esc(a.goal)}</dd></div><div><dt>Weight</dt><dd>${esc(w)}</dd></div>
        <div><dt>Experience</dt><dd>${esc(a.experience)}</dd></div><div><dt>Days / week</dt><dd>${esc(a.days)}</dd></div>
        <div><dt>Trains at</dt><dd>${esc(a.location)}</dd></div><div><dt>Diet</dt><dd>${esc(a.diet)}</dd></div>
        <div><dt>Timeline</dt><dd>${esc(a.timeline)}</dd></div><div><dt>Budget</dt><dd>${esc(a.budget)}</dd></div>
        <div class="wide"><dt>What failed before</dt><dd>${esc(a.failed.join(', ') || '—')}</dd></div>
        ${a.event ? `<div class="wide"><dt>Deadline / event</dt><dd>${esc(a.event)}</dd></div>` : ''}
      </dl></section>
      ${ai.followups?.length ? `<section class="d-sec" style="--i:4"><h3>Auto follow-up sequence ${stopped ? '· stopped (lead responded)' : ''}</h3><div class="seq">
        ${ai.followups.map((f) => {
          const sent = hoursOld >= f.day * 24;
          const cls = stopped && !sent ? 'skip' : sent ? 'sent' : '';
          const state = sent ? 'Sent' : stopped ? 'Cancelled' : `Scheduled · day ${f.day}`;
          return `<div class="msg ${cls}"><div class="msg-top"><span class="ch ${f.channel === 'whatsapp' ? 'wa' : ''}">${f.channel === 'whatsapp' ? '● WhatsApp' : '✉ Email'} · Day ${f.day}</span><span>${state}</span></div>
            ${f.subject ? `<b>${esc(f.subject)}</b>` : ''}<p>${esc(f.message)}</p></div>`;
        }).join('')}</div></section>` : ''}
      <div class="d-foot"><span>${ai.model && ai.model !== 'demo' && ai.model !== 'fallback' ? `Written by ${esc(ai.model)}` : ai.model === 'demo' ? 'Sample lead' : 'Template plan'}</span><button data-del>Delete lead</button></div>`;
    drawer.hidden = false; bg.hidden = false; drawer.scrollTop = 0;
    $('.quiz-close', drawer).onclick = close;
    $('.d-actions', drawer).onclick = async (e) => {
      const b = e.target.closest('[data-st]'); if (!b) return;
      const r = await fetch(`/api/leads/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: b.dataset.st }) });
      if (r.ok) { Object.assign(l, await r.json()); renderKpis(); renderList(); openLead(id); }
    };
    $('[data-del]', drawer).onclick = async () => {
      if (!confirm(`Delete ${a.name}'s lead? This can't be undone.`)) return;
      await fetch(`/api/leads/${id}`, { method: 'DELETE' });
      leads = leads.filter((x) => x.id !== id); close(); renderKpis(); renderList();
    };
  }

  load();
})();
