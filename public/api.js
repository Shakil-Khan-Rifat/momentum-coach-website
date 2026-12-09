// Talks to server.js when it is running. On a static host (GitHub Pages) there is no /api,
// so the same calls are answered in the browser: template plans, leads kept in localStorage.
(() => {
  const KEY = 'momentum_leads';
  const { scoreLead, fallbackPlan, seedLeads } = window.MomentumShared;

  let mem = null; // used when localStorage is blocked
  const load = () => {
    if (mem) return mem;
    try { const l = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(l)) return (mem = l); } catch { /* reseed */ }
    const l = seedLeads(); save(l); return l;
  };
  const save = (l) => {
    mem = l.slice(0, 200);
    try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* storage full or blocked */ }
  };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

  function local(method, path, body = {}) {
    const leads = load();
    if (path === '/api/assess') {
      const a = { event: '', whatsapp: '', failed: [], unit: 'kg', ...body };
      const ai = fallbackPlan(a);
      const lead = { id: uuid(), createdAt: Date.now(), status: 'new', bookedAt: null, slot: null, answers: a, ai, ...scoreLead(a) };
      leads.unshift(lead); save(leads);
      const { headline, intro, weeks, projection, coachNote } = ai;
      return { id: lead.id, name: a.name, plan: { headline, intro, weeks, projection, coachNote }, aiPowered: false };
    }
    if (path === '/api/book') {
      const lead = leads.find((l) => l.id === body.id);
      if (lead) { lead.slot = body.slot; lead.status = 'booked'; lead.bookedAt = Date.now(); save(leads); }
      return { ok: true, slot: body.slot };
    }
    if (path === '/api/leads') return { leads, local: true };
    const id = path.split('/')[3];
    const lead = leads.find((l) => l.id === id);
    if (method === 'PATCH' && lead) { lead.status = body.status; save(leads); return lead; }
    if (method === 'DELETE') { save(leads.filter((l) => l.id !== id)); return { ok: true }; }
    return {};
  }

  let isStatic = false;
  // Returns { ok, status, data }. Real server errors (400, 401, 429) come back as-is.
  async function call(method, path, body) {
    if (!isStatic) {
      try {
        const r = await fetch(path, {
          method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined,
        });
        if ((r.headers.get('content-type') || '').includes('application/json')) return { ok: r.ok, status: r.status, data: await r.json() };
      } catch { /* no server */ }
      isStatic = true;
    }
    return { ok: true, status: 200, data: local(method, path, body) };
  }

  window.MomentumApi = { call, get isStatic() { return isStatic; } };
})();
