// PRmonster hi-fi kit behaviour (lab). Large title collapse, pull to refresh, swipe rows, bottom sheet, copy.
(() => {
  const nav = document.getElementById('nav'), lt = document.getElementById('lt'), ptr = document.getElementById('ptr');
  const toast = (m) => { const t = document.getElementById('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 1600); };
  // 1. large title collapses into the nav bar once it scrolls under it
  const onScroll = () => { if (!lt) return; const r = lt.getBoundingClientRect(); nav.classList.toggle('collapsed', r.bottom < nav.getBoundingClientRect().bottom + 4); };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  // 2. pull to refresh (touch only; the lab Review shot shows the spinner state)
  let y0 = null;
  addEventListener('touchstart', (e) => { y0 = scrollY <= 0 ? e.touches[0].clientY : null; }, { passive: true });
  addEventListener('touchmove', (e) => { if (y0 !== null && e.touches[0].clientY - y0 > 70 && ptr) ptr.classList.add('on'); }, { passive: true });
  addEventListener('touchend', () => { if (ptr && ptr.classList.contains('on')) setTimeout(() => ptr.classList.remove('on'), 900); y0 = null; });
  // 3. swipe rows: right = approve (only when nothing is missing, otherwise it opens the item), left = skip with a reason
  document.querySelectorAll('.sw').forEach((sw) => {
    const row = sw.querySelector('.row'); let x0 = null, dx = 0;
    sw.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; dx = 0; row.style.transition = 'none'; }, { passive: true });
    sw.addEventListener('touchmove', (e) => { if (x0 === null) return; dx = e.touches[0].clientX - x0; row.style.transform = `translateX(${Math.max(-120, Math.min(120, dx))}px)`; }, { passive: true });
    sw.addEventListener('touchend', () => {
      row.style.transition = ''; row.style.transform = '';
      if (dx > 80) { if (sw.dataset.gaps === '0') toast('Approved. Goes out at 06:00.'); else openSheet(); }
      if (dx < -80) toast('Skipped. Tell us why?');
      x0 = null;
    });
  });
  // 4. bottom sheet for an open item; the screen behind steps back
  const openSheet = () => { if (!document.getElementById('sheet')) return; document.body.classList.add('sheet-on'); document.documentElement.classList.add('sheet-on'); };
  const closeSheet = () => { document.body.classList.remove('sheet-on'); document.documentElement.classList.remove('sheet-on'); };
  window.openSheet = openSheet;
  document.querySelectorAll('[data-sheet]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); openSheet(); }));
  document.querySelectorAll('[data-close]').forEach((a) => a.addEventListener('click', closeSheet));
  document.querySelectorAll('[data-approve]').forEach((b) => b.addEventListener('click', () => toast('Add your line first')));
  document.querySelectorAll('[data-skip]').forEach((b) => b.addEventListener('click', () => toast('Not a fit, not now, already there, other')));
  // 5. copy buttons on the step kit
  document.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => { navigator.clipboard && navigator.clipboard.writeText(b.dataset.copy); toast('Copied'); }));
})();
