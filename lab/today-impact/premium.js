// PRmonster Today with impact, premium pass (lab). Vanilla JS, no framework.
// Large title collapse, reveal on scroll, count-ups, chart draw-in, ring fill, chart scrub, Wallet pass swipe, toast.
// "#still" in the URL (screenshots) or prefers-reduced-motion: everything shows in its final state at once.
(() => {
  const still = location.hash.includes('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.body.classList.add(still ? 'still' : 'js');
  const toast = (m) => { const t = document.getElementById('toast'); if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 1700); };

  // 1. large title collapses into the frosted nav bar
  const nav = document.getElementById('nav'), lt = document.getElementById('lt');
  const onScroll = () => { if (!nav || !lt) return; nav.classList.toggle('collapsed', lt.getBoundingClientRect().bottom < nav.getBoundingClientRect().bottom + 4); };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // 2. count-ups (ease out expo); tabular numerals keep the width steady
  const count = (el) => {
    if (el._done) return; el._done = true;
    const to = parseFloat(el.dataset.count), dec = +el.dataset.dec || 0, t0 = performance.now(), dur = 1300 + Math.min(700, to * 30);
    const step = (t) => { const p = Math.min(1, (t - t0) / dur), e = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      el.textContent = (to * e).toFixed(dec); if (p < 1) requestAnimationFrame(step); };
    el.textContent = (0).toFixed(dec); requestAnimationFrame(step);
  };

  // 3. reveal: cards rise in; charts, rings and gauges draw once they are on screen
  if (!still) {
    document.querySelectorAll('.clip,.hero,.mt,.wallet,.only,.feedsum,.ev,.rung,.list,.pending').forEach((el) => el.classList.add('reveal'));
    document.querySelectorAll('.num').forEach((n) => { n.textContent = (0).toFixed(+n.dataset.dec || 0); });
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return; const el = e.target; io.unobserve(el); el.classList.add('in');
      el.querySelectorAll('.num').forEach(count); if (el.classList.contains('num')) count(el);
    }), { threshold: .15, rootMargin: '0px 0px -6% 0px' });
    document.querySelectorAll('.reveal,[data-anim],.num').forEach((el) => io.observe(el));
  }

  // 4. chart scrub: drag (or hover) to read any week; releasing brings back the end point label
  window.__scrub = [];
  document.querySelectorAll('.chart').forEach((c) => {
    const pts = JSON.parse(c.dataset.pts), W = +c.dataset.w, H = +c.dataset.h, svg = c.querySelector('svg');
    const cur = svg.querySelector('.cur'), line = cur.querySelector('line'), dot = cur.querySelector('circle'), tip = c.querySelector('.tip');
    let last = -1;
    const show = (clientX) => {
      const r = svg.getBoundingClientRect(), x = (clientX - r.left) / r.width * W;
      let k = 0; pts.forEach((p, i) => { if (Math.abs(p[0] - x) < Math.abs(pts[k][0] - x)) k = i; });
      const [px, py, label, v] = pts[k];
      line.setAttribute('x1', px); line.setAttribute('x2', px); dot.setAttribute('cx', px); dot.setAttribute('cy', py);
      tip.style.left = Math.min(86, Math.max(14, px / W * 100)) + '%'; tip.style.top = `calc(${py / H * 100}% - 12px)`;
      tip.querySelector('b').textContent = v + (v === 1 ? ' place' : ' places'); tip.querySelector('span').textContent = label;
      c.classList.add('scrub');
      if (k !== last && navigator.vibrate) navigator.vibrate(4); last = k;
    };
    const hide = () => { c.classList.remove('scrub'); last = -1; };
    svg.addEventListener('pointerdown', (e) => { svg.setPointerCapture(e.pointerId); show(e.clientX); });
    svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) show(e.clientX); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => svg.addEventListener(t, hide));
    window.__scrub.push({ show: (f) => { const r = svg.getBoundingClientRect(); show(r.left + r.width * f); }, hide });
  });

  // 5. Wallet pass: drag sideways; left skips, right approves only when nothing is missing (otherwise it asks for the line)
  document.querySelectorAll('.pass').forEach((p) => {
    let x0 = null, dx = 0;
    p.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; x0 = e.clientX; dx = 0; p.style.transition = 'none'; });
    addEventListener('pointermove', (e) => { if (x0 === null) return; dx = e.clientX - x0; p.style.transform = `translateX(${dx * .9}px) rotate(${dx / 40}deg)`; });
    addEventListener('pointerup', () => {
      if (x0 === null) return; p.style.transition = ''; p.style.transform = '';
      if (dx > 90) toast(p.dataset.gaps === '0' ? 'Approved. Goes out with the next run.' : 'Add your line first');
      if (dx < -90) toast('Skipped. Tell us why?');
      x0 = null;
    });
  });
  document.querySelectorAll('.btn.p').forEach((b) => b.addEventListener('click', () => toast('Add your line first')));
  document.querySelectorAll('.btn.s').forEach((b) => b.addEventListener('click', () => toast('Not a fit, not now, already there, other')));
  document.querySelectorAll('a[href="#"]').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));
})();
