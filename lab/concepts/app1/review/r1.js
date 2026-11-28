/* Review 1, Margin. One draft at a time, read like a document. The line you are on lights up its source beside it:
   the card travels to the line and the words the line took from the quote are underlined in turn. Approve signs every line. */
(function () {
  var A = null, busy = false, root = $('#app');
  var WIDE = function () { return matchMedia('(min-width:900px)').matches; };
  function queue() { return ITEMS.filter(function (it) { return !S.done[it.id] && !S.later[it.id]; }); }
  function cur() { return queue()[0]; }
  function lineHtml(it, l, k) {
    if (l.k === 'gap') { var v = (S.fill[it.id] || {})[k];
      return v ? '<span class="ln you" tabindex="0" role="button" data-k="' + k + '">' + E(v) + '</span>' : '<button type="button" class="gap" data-k="' + k + '" aria-label="Needs your words: ' + E(l.q) + '">Add ' + E(l.t) + '</button>'; }
    var src = l.refs.length || l.k === 'v';
    return '<span class="ln' + (src ? '' : ' plain') + '"' + (src ? ' tabindex="0" role="button"' : '') + ' data-k="' + k + '">' + E(l.t) + '</span>'; }
  function partsHtml(it) { var h = '';
    if (it.subject) h += '<section class="pt"><p class="lb s m">Subject</p><p>' + it.subject.paras[0].map(function (l, li) { return lineHtml(it, l, 's.0.' + li); }).join(' ') + '</p></section>';
    it.parts.forEach(function (p, pi) { h += '<section class="pt"><p class="lb s m">' + E(p.label) + (p.reused ? ' <span class="sim">Reused from your TechIsland draft</span>' : '') + '</p>' +
      p.paras.map(function (para, ai) { return '<p>' + para.map(function (l, li) { return lineHtml(it, l, key(pi, ai, li)); }).join(' ') + '</p>'; }).join('') + '</section>'; });
    return h; }
  function lineOf(it, k) { if (k.indexOf('s.') === 0) return it.subject.paras[0][+k.split('.')[2]]; var a = k.split('.').map(Number); return it.parts[a[0]].paras[a[1]][a[2]]; }
  function checkFor(it, t) { var n = function (x) { return String(x).toLowerCase().replace(/[^a-z0-9]/g, ''); }; return it.checks.filter(function (c) { return n(c.now) === n(t); })[0]; }
  function cardHtml(it, k) { var l = lineOf(it, k), t = lineText(it, l, k), h = '';
    if (l.k === 'gap') h = '<p class="s m cap">Your words</p><p>' + E(t) + '</p><p class="s m" style="margin-top:8px">You wrote this. It goes in exactly as typed.</p>';
    else if (l.k === 'v') h = '<p class="s m cap">Filled from</p><p class="w">' + E(l.src || 'Your brief') + '</p>' + (l.src_url ? '<p class="s" style="margin-top:4px"><a class="lnk" href="' + E(l.src_url) + '" target="_blank" rel="noopener">' + E(l.src_url.replace(/^https?:\/\//, '')) + '</a></p>' : '');
    else { h = '<p class="s m cap">' + (l.refs.length === 1 ? 'From one source' : 'From ' + l.refs.length + ' sources') + '</p>' + l.refs.map(function (n) { var s = src(it, n);
        return '<div class="sq"><p class="s sqh"><img class="fv" src="' + fav(s.dom.split('/')[0]) + '" width="16" height="16" alt=""><span class="w">' + E(s.own ? 'Your words' : s.label) + '</span><a class="lnk m" href="' + E(s.url) + '" target="_blank" rel="noopener">' + E(s.dom) + '</a></p><p class="quote s">\u201c' + lightQuote(s.quote, t) + '\u201d</p></div>'; }).join('');
      var c = checkFor(it, t); if (c) h += '<div class="fc s"><p class="w">The fact-checker rewrote this line</p><p class="m" style="margin-top:4px"><s>' + E(c.was) + '</s></p><p class="bd" style="margin-top:4px">' + E(c.why) + '</p></div>'; }
    return h; }
  function render(enter) {
    var it = cur(), n = ITEMS.length, dn = ITEMS.filter(function (x) { return S.done[x.id]; }).length;
    var bars = ITEMS.map(function (x) { return '<i class="' + (S.done[x.id] ? 'dn' : x === it ? 'on' : '') + '"></i>'; }).join('');
    if (!it) { root.innerHTML = '<div class="fin in"><span class="qpr" aria-hidden="true">' + bars + '</span><h1 class="d">Nothing waits on <b>you</b><span class="k">.</span></h1>' +
        '<p class="bd">' + dn + ' approved' + (Object.keys(S.later).length ? ', ' + Object.keys(S.later).length + ' for later' : '') + '. Each goes out exactly as you approved it. If a single word has to change, it comes back to you first.</p><ul>' +
        ITEMS.filter(function (x) { return S.done[x.id]; }).map(function (x) { return '<li class="s"><img class="fv" src="' + fav(x.dom) + '" width="16" height="16" alt=""><span class="w">' + E(x.place) + '</span><span class="m">' + E(x.type) + ', approved ' + S.done[x.id].at + '</span></li>'; }).join('') +
        '</ul><p class="s" style="margin-top:32px"><button type="button" class="lnk" id="again">Start over</button></p></div>'; $('#again').onclick = function () { S.done = {}; S.later = {}; render(true); }; return; }
    var gaps = openGaps(it), total = 0; eachLine(it, function (l) { if (l.refs.length || l.k === 'v') total++; });
    root.innerHTML = '<div class="' + (enter ? 'in' : '') + '"><div class="r1-top"><span class="qpr" aria-label="Item ' + (dn + 1) + ' of ' + n + '">' + bars + '</span><span class="s m num">' + (ITEMS.indexOf(it) + 1) + ' of ' + n + '</span></div>' +
      '<header class="r1-h"><p class="pl s"><img src="' + fav(it.dom) + '" alt="" width="24" height="24"><span class="w">' + E(it.type) + '</span><span class="m">' + E(it.dom) + '</span></p>' +
      '<h1 class="d">' + E(it.place) + '</h1>' + (it.why ? '<p class="bd why">' + E(it.why) + '</p>' : '') + '</header>' +
      '<div class="r1-g"><article class="doc" aria-label="Draft for ' + E(it.place) + '"><p class="tip s m"><span class="dk">Point at a line to see where it comes from.</span><span class="ph">Tap a line to see where it comes from.</span>' + (gaps ? ' ' + (gaps === 1 ? 'One gap needs' : gaps + ' gaps need') + ' your words.' : '') + '</p>' + partsHtml(it) +
      (it.paid ? '<p class="s m" style="margin-top:32px">' + E(it.paid) + '</p>' : '') + '</article><aside class="mg" aria-live="polite"><div class="card" id="card"></div></aside></div>' +
      '<div class="bar"><button type="button" class="btn" id="ok"' + (gaps ? ' aria-disabled="true"' : '') + '>' + (gaps ? (gaps === 1 ? '1 line needs your words' : gaps + ' lines need your words') : E(it.cta)) + (gaps ? '' : ' <span class="kc" aria-hidden="true">A</span>') + '</button>' +
      '<button type="button" class="lnk s" id="later">Later</button><span class="hint s m"><span class="kc">J</span><span class="kc">K</span> line by line</span></div></div>';
    $$('.ln:not(.plain)', root).forEach(function (el) { el.onclick = function () { focusLine(el.dataset.k, true); }; el.onfocus = function () { if (WIDE()) focusLine(el.dataset.k); }; el.onmouseenter = function () { if (WIDE()) focusLine(el.dataset.k); }; });
    $$('.gap', root).forEach(function (el) { el.onclick = function () { fill(it, el.dataset.k); }; });
    $('#ok').onclick = approve; $('#later').onclick = later;
    var first = $('.ln:not(.plain)', root); if (first && WIDE()) focusLine(first.dataset.k);
  }
  function focusLine(k, tap) { var it = cur(), el = $('.ln[data-k="' + k + '"]', root); if (!el) return; A = k;
    $$('.ln.on', root).forEach(function (x) { x.classList.remove('on'); }); el.classList.add('on');
    if (WIDE()) { var c = $('#card'), g = $('.r1-g'); c.innerHTML = cardHtml(it, k); var gt = g.getBoundingClientRect().top, y = el.getBoundingClientRect().top - gt - 24, max = Math.max(0, $('.doc').offsetHeight - c.offsetHeight);
      $('.mg').style.height = $('.doc').offsetHeight + 'px'; c.style.transform = 'translateY(' + Math.max(0, Math.min(y, max)) + 'px)'; lit(c); return; }
    if (!tap) return; var p = el.closest('p'), open = p.nextElementSibling && p.nextElementSibling.classList.contains('inl') && p.nextElementSibling.dataset.k === k;
    $$('.inl', root).forEach(function (x) { x.remove(); }); if (open) { el.classList.remove('on'); return; }
    var box = document.createElement('div'); box.className = 'inl'; box.dataset.k = k; box.innerHTML = cardHtml(it, k); p.after(box); lit(box); if (!RM) setTimeout(function () { box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 120); }
  function fill(it, k) { var l = lineOf(it, k);
    sheet(gapHtml(it, l, k), { label: 'Add your words', on: function (bx) { var t = $('textarea', bx); grow(t);
      $('[data-x]', bx).onclick = closeSheet; $('[data-save]', bx).onclick = function () { if (!t.value.trim()) { t.focus(); return; } setFill(it, k, t.value); closeSheet(); render(false); focusLine(k); };
      t.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('[data-save]', bx).click(); }); } }); }
  function approve() { var it = cur(); if (!it || busy) return; if (openGaps(it)) { var g = $('.gap', root); g.scrollIntoView({ block: 'center', behavior: RM ? 'auto' : 'smooth' }); setTimeout(function () { g.click(); }, RM ? 0 : 350); return; }
    busy = true; var at = clock(); sha(plainText(it)).then(function (h) { S.done[it.id] = { at: at, hash: h }; });
    var ls = $$('.ln', root); $$('.ln.on', root).forEach(function (x) { x.classList.remove('on'); }); $$('.inl', root).forEach(function (x) { x.remove(); });
    var c = $('#card'); if (c) c.innerHTML = '<p class="w">Approved, ' + at + '</p><p class="bd" style="margin-top:8px">Every line checked against its source. These exact words are what goes out.</p><p class="s m" style="margin-top:8px">In the lab nothing is sent.</p>';
    ls.forEach(function (x, i) { x.style.setProperty('--dl', (RM ? 0 : i * 70) + 'ms'); x.classList.add('ok'); });
    var b = $('#ok'); b.innerHTML = 'Approved <span class="chk" style="border-color:#fff"></span>';
    setTimeout(function () { var w = root.firstElementChild; if (!RM) w.classList.add('out'); setTimeout(function () { busy = false; S.done[it.id] = S.done[it.id] || { at: at }; render(true); scrollTo(0, 0); }, RM ? 0 : 420); }, RM ? 300 : ls.length * 70 + 700); }
  function later() { var it = cur(); if (!it || busy) return; S.later[it.id] = 1; render(true); scrollTo(0, 0); }
  addEventListener('keydown', function (e) { if ($('#sh.on') || /input|textarea/i.test((e.target.tagName || ''))) return; var k = e.key.toLowerCase();
    if (k === 'a') { e.preventDefault(); approve(); } else if (k === 'l') { later(); }
    else if (k === 'j' || k === 'k' || e.key === 'ArrowDown' || e.key === 'ArrowUp') { var ls = $$('.ln:not(.plain),.gap', root); if (!ls.length) return; e.preventDefault();
      var i = ls.findIndex(function (x) { return x.dataset.k === A; }); i = Math.max(0, Math.min(ls.length - 1, i + (k === 'j' || e.key === 'ArrowDown' ? 1 : -1))); ls[i].focus(); if (ls[i].classList.contains('ln')) focusLine(ls[i].dataset.k); } });
  var lw = innerWidth; addEventListener('resize', function () { if (Math.abs(innerWidth - lw) < 40) return; lw = innerWidth; render(false); });
  var q = new URLSearchParams(location.search); (q.get('skip') || '').split(',').filter(Boolean).forEach(function (id) { S.done[id] = { at: '09:41' }; });
  render(false);
  if (q.get('line') && WIDE()) { var ls = $$('.ln:not(.plain)', root); if (ls[+q.get('line')]) focusLine(ls[+q.get('line')].dataset.k); }
  if (q.get('tap')) { var lt = $$('.ln:not(.plain)', root)[+q.get('tap')]; if (lt) lt.click(); }
})();
