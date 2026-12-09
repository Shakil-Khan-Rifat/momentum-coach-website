// Site-wide motion: split headline, reveals, counters, cursor, magnetic buttons, tilt, spotlight.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // Split hero lines into letters
  $$('.hero-title .split').forEach((el, l) => {
    const html = el.innerHTML;
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          for (const c of n.textContent) {
            const s = document.createElement('span');
            s.className = 'ch'; s.textContent = c;
            s.style.setProperty('--i', i++); s.style.setProperty('--l', l);
            frag.appendChild(s);
          }
          n.replaceWith(frag);
        } else walk(n);
      });
    };
    walk(tmp);
    el.innerHTML = tmp.innerHTML;
  });
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('loaded')));

  // Stagger reveals inside the same parent
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const sibs = $$('.reveal:not(.in)', e.target.parentElement);
      e.target.style.setProperty('--rd', `${Math.max(0, sibs.indexOf(e.target)) * 0.09}s`);
      e.target.classList.add('in');
      io.unobserve(e.target);
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  $$('.reveal').forEach((el) => io.observe(el));

  // Count-up stats
  const countIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target, to = parseFloat(el.dataset.count), dec = +el.dataset.dec || 0, suf = el.dataset.suffix || '';
      const t0 = performance.now(), dur = reduce ? 1 : 1800;
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / dur), v = to * (1 - Math.pow(1 - p, 4));
        el.textContent = (dec ? v.toFixed(dec) : Math.round(v).toLocaleString()) + suf;
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      countIO.unobserve(el);
    });
  }, { threshold: 0.6 });
  $$('[data-count]').forEach((el) => countIO.observe(el));

  // Scroll: progress bar, nav hide, method progress
  const bar = document.querySelector('.scroll-bar');
  const nav = document.querySelector('.nav');
  const method = document.querySelector('.method');
  const mp = document.querySelector('.method-progress');
  const steps = $$('.step');
  let lastY = 0;
  const onScroll = () => {
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    nav.classList.toggle('hide', y > lastY && y > 300);
    lastY = y;
    if (method) {
      const r = method.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (innerHeight * 0.6 - r.top) / r.height));
      mp.style.setProperty('--mp', p);
      steps.forEach((s) => {
        const sr = s.getBoundingClientRect();
        s.classList.toggle('active', sr.top < innerHeight * 0.6 && sr.bottom > innerHeight * 0.35);
      });
    }
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Heart-rate number wanders
  const bpm = document.querySelector('[data-bpm]');
  if (bpm && !reduce) setInterval(() => { bpm.textContent = 136 + Math.round(Math.random() * 14); }, 1300);

  if (reduce || matchMedia('(hover: none)').matches) return;

  // Cursor
  const cur = document.querySelector('.cursor');
  let cx = 0, cy = 0, tx = 0, ty = 0;
  addEventListener('mousemove', (e) => { tx = e.clientX; ty = e.clientY; cur.classList.add('on'); });
  document.addEventListener('mouseleave', () => cur.classList.remove('on'));
  (function loop() {
    cx += (tx - cx) * 0.2; cy += (ty - cy) * 0.2;
    cur.style.transform = `translate(${cx}px, ${cy}px)`;
    requestAnimationFrame(loop);
  })();
  document.addEventListener('mouseover', (e) => {
    cur.classList.toggle('big', Boolean(e.target.closest('.btn, .opt, .day, .slot')));
  });

  // Magnetic buttons
  document.addEventListener('mousemove', (e) => {
    $$('.magnetic').forEach((b) => {
      const r = b.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const near = Math.hypot(dx, dy) < Math.max(r.width, r.height);
      b.style.transform = near ? `translate(${dx * 0.18}px, ${dy * 0.28}px)` : '';
    });
  });

  // Tilt hero panel
  const tilt = document.querySelector('[data-tilt]');
  if (tilt) {
    const panel = tilt.querySelector('.panel-main');
    tilt.addEventListener('mousemove', (e) => {
      const r = tilt.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      panel.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 14}deg)`;
    });
    tilt.addEventListener('mouseleave', () => { panel.style.transform = ''; });
  }

  // Spotlight follows mouse
  document.addEventListener('mousemove', (e) => {
    const el = e.target.closest('[data-spot]');
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
  });
})();
