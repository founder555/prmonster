// PRmonster hi-fi kit, desktop behaviour (lab). A Ready for you row opens its item in the pane; up and down arrows move between them.
(() => {
  const toast = (m) => { const t = document.getElementById('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 1600); };
  const rows = [...document.querySelectorAll('[data-sel]')];
  const select = (k) => {
    rows.forEach((r) => r.classList.toggle('sel', r.dataset.sel === k));
    document.querySelectorAll('.det').forEach((d) => { d.hidden = d.dataset.item !== k; });
  };
  window.select = select;
  rows.forEach((r) => r.addEventListener('click', (e) => { e.preventDefault(); select(r.dataset.sel); }));
  addEventListener('keydown', (e) => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key) || e.target.closest('input,textarea,[contenteditable]')) return;
    const i = rows.findIndex((r) => r.classList.contains('sel')), j = i + (e.key === 'ArrowDown' ? 1 : -1);
    if (rows[j]) { e.preventDefault(); select(rows[j].dataset.sel); }
  });
  document.querySelectorAll('[data-approve]').forEach((b) => b.addEventListener('click', () => toast('Add your line first')));
  document.querySelectorAll('[data-skip]').forEach((b) => b.addEventListener('click', () => toast('Not a fit, not now, already there, other')));
  document.querySelectorAll('[data-refresh]').forEach((b) => b.addEventListener('click', () => { b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin'); }));
  select('sg');
})();
