/* Review (final). Desk: a list of everything to review, grouped Ready / Needs your words. Margin: the item reads like a
   document, the line you are on shows its source quote beside it with the words it took underlined. Approve: every line
   underlines in turn, then the item becomes a document that falls into the Approved folder (Deck). Phones: list first,
   tap opens the item, back returns; the folder sits beside the approve button, just above the Review tab. */
(function () {
  var root = $('#app'), sel = null, busy = false, A = null, nApproved = 0;
  var WIDE = function () { return matchMedia('(min-width:900px)').matches; };
  var FOLDER = '<svg viewBox="0 0 40 34" aria-hidden="true"><path d="M2 6a2 2 0 0 1 2-2h10l3 3h19a2 2 0 0 1 2 2v21a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" fill="#E9E3D9" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<rect class="pp" x="7" y="9" width="25" height="12" rx="1.5" fill="#fff" stroke="#111" stroke-width="1.2"/><path class="pp" d="M11 13h12M11 16.5h8" stroke="#cfc9c0" stroke-width="1.4" stroke-linecap="round"/>' +
    '<g class="fl"><path d="M2 13.5h36v16.5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" fill="#F5F3EF" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/><rect x="6" y="26" width="9" height="2" rx="1" fill="#E8201B"/></g></svg>';
  function DOC(it) { return '<svg viewBox="0 0 56 70" aria-hidden="true"><path d="M7 1.5h31l16.5 16.5v46a4.5 4.5 0 0 1-4.5 4.5H7a4.5 4.5 0 0 1-4.5-4.5V6A4.5 4.5 0 0 1 7 1.5z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/>' +
    '<path d="M38 1.5V13a5 5 0 0 0 5 5h11.5" fill="#F5F3EF" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/>' +
    '<image href="' + fav(it.dom) + '" x="10" y="10" width="12" height="12"/>' +
    '<path d="M10 30h34M10 37h30M10 44h24" stroke="#cfc9c0" stroke-width="2.4" stroke-linecap="round"/><path d="M10 48h24" stroke="#E8201B" stroke-width="1.6" stroke-linecap="round"/>' +
    '<circle cx="42" cy="56" r="8" fill="#E8201B"/><path d="m38.4 56.2 2.5 2.5 4.8-5.1" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'; }
  var CHEV = '<svg class="chev" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3.5 4.5 4.5L6 12.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function pending() { return ITEMS.filter(function (it) { return !S.done[it.id]; }); }
  function groups() { var r = [], n = []; pending().forEach(function (it) { (openGaps(it) ? n : r).push(it); }); return [['Ready', r], ['Needs your words', n]]; }
  function flat() { return [].concat(groups()[0][1], groups()[1][1]); }
  function byId(id) { return ITEMS.filter(function (x) { return x.id === id; })[0]; }
  function folderBtn(id) { return '<button type="button" class="fold" id="' + id + '" aria-label="Approved folder, ' + nApproved + ' items">' + FOLDER + '<span class="lbl">Approved</span><span class="cnt">' + nApproved + '</span></button>'; }
  /* list panel (Desk) */
  function listHtml() { var gs = groups(), n = gs[0][1].length + gs[1][1].length;
    return '<div class="lph"><h1 class="d">' + '<b class="num">' + n + '</b> to review' + '<span class="k">.</span></h1>' + folderBtn('fold') + '</div>' +
      gs.filter(function (g) { return g[1].length; }).map(function (g) { return '<div class="gp"><p class="s m"><span>' + g[0] + '</span><span class="num">' + g[1].length + '</span></p>' +
        g[1].map(function (it) { var gp = openGaps(it);
          return '<button type="button" class="row" data-id="' + it.id + '"' + (it.id === sel && WIDE() ? ' aria-current="true"' : '') + '><img class="fv" src="' + fav(it.dom) + '" width="16" height="16" alt=""><span class="pl">' + E(it.place) + '</span><span class="ty s m">' + E(it.type) + '</span>' +
            '<span class="st s' + (gp ? ' gp2' : ' m') + '">' + (gp ? (gp === 1 ? '1 gap' : gp + ' gaps') : 'Ready') + '</span>' + CHEV + '</button>'; }).join('') + '</div>'; }).join('') +
      (n ? '' : '<p class="lpn s m">Open the folder to see what you approved.</p>'); }
  /* item view (Margin) */
  function lineOf(it, k) { if (k.indexOf('s.') === 0) return it.subject.paras[0][+k.split('.')[2]]; var a = k.split('.').map(Number); return it.parts[a[0]].paras[a[1]][a[2]]; }
  function L(it, l, k) { if (l.k === 'gap') { var v = (S.fill[it.id] || {})[k];
      return v ? '<span class="ln you" tabindex="0" role="button" data-k="' + k + '">' + E(v) + '</span>' : '<button type="button" class="gap" data-k="' + k + '" aria-label="Needs your words: ' + E(l.q) + '">Add ' + E(l.t) + '</button>'; }
    var s = l.refs.length || l.k === 'v'; return '<span class="ln' + (s ? '' : ' plain') + '"' + (s ? ' tabindex="0" role="button"' : '') + ' data-k="' + k + '">' + E(l.t) + '</span>'; }
  function paras(it, pi) { return it.parts[pi].paras.map(function (para, ai) { return '<p>' + para.map(function (l, li) { return L(it, l, key(pi, ai, li)); }).join(' ') + '</p>'; }).join(''); }
  function docHtml(it) { var h = '';
    if (it.subject) h += '<section class="pt"><p class="lb s m">Subject</p><p>' + it.subject.paras[0].map(function (l, li) { return L(it, l, 's.0.' + li); }).join(' ') + '</p></section>';
    it.parts.forEach(function (p, pi) {
      if (it.kind === 'listing' && p.key === 'name') { h += '<section class="pt"><p class="lb s m">Name and logo</p><div class="ls"><img src="' + fav('aloya.cy') + '" alt="Aloya CY logo" width="48" height="48"><div>' + paras(it, pi) + '</div></div></section>'; return; }
      h += '<section class="pt"><p class="lb s m">' + E(p.label) + (p.reused ? ' <span class="sim">Reused from your TechIsland draft</span>' : '') + '</p>' + paras(it, pi) + '</section>';
      if (it.id === 'showcase' && p.key === 'tagline') h += '<section class="pt"><p class="lb s m">Picture</p><img class="pic" src="' + HERO + '" width="1440" height="900" alt="The aloya.cy home page"><p class="s m cap2">The aloya.cy home page, captured 28 Nov 2026.</p></section>'; });
    if (it.paid) h += '<p class="s m" style="margin-top:28px">' + E(it.paid) + '</p>';
    return h; }
  function srcStrip(it) { return '<p class="s sb"><span class="w">' + it.sources.length + (it.sources.length === 1 ? ' source' : ' sources') + '</span><span class="fvs">' +
    it.sources.filter(function (s, i, a) { return a.findIndex(function (x) { return x.dom.split('/')[0] === s.dom.split('/')[0]; }) === i; }).map(function (s) {
      return '<a href="' + E(s.url) + '" target="_blank" rel="noopener" title="' + E(s.dom) + '"><img class="fv" src="' + fav(s.dom.split('/')[0]) + '" width="16" height="16" alt="' + E(s.dom) + '"></a>'; }).join('') + '</span></p>'; }
  function checkFor(it, t) { var n = function (x) { return String(x).toLowerCase().replace(/[^a-z0-9]/g, ''); }; return it.checks.filter(function (c) { return n(c.now) === n(t); })[0]; }
  function quoteHtml(it, k) { var l = lineOf(it, k), t = lineText(it, l, k);
    if (l.k === 'gap') return '<p class="s m">Your words</p><p class="s" style="margin-top:6px">' + E(t) + '</p><p class="s m" style="margin-top:6px">You wrote this. It goes in exactly as typed.</p>';
    if (l.k === 'v') return '<p class="s m">Filled from</p><p class="s w" style="margin-top:6px">' + E(l.src || 'Your brief') + '</p>' + (l.src_url ? '<p class="s" style="margin-top:4px"><a class="lnk" href="' + E(l.src_url) + '" target="_blank" rel="noopener">' + E(l.src_url.replace(/^https?:\/\//, '')) + '</a></p>' : '');
    var h = l.refs.map(function (n) { var s = src(it, n);
      return '<div class="sq"><p class="s sqh"><img class="fv" src="' + fav(s.dom.split('/')[0]) + '" width="16" height="16" alt=""><span class="w">' + E(s.own ? 'Your words' : s.label) + '</span><a class="lnk m" href="' + E(s.url) + '" target="_blank" rel="noopener">' + E(s.dom) + '</a></p><p class="quote s">\u201c' + lightQuote(s.quote, t) + '\u201d</p></div>'; }).join('');
    var c = checkFor(it, t); if (c) h += '<div class="fc s"><p class="w">The fact-checker rewrote this line</p><p class="m" style="margin-top:4px"><s>' + E(c.was) + '</s></p><p class="bd" style="margin-top:4px">' + E(c.why) + '</p></div>';
    return h; }
  function itemHtml(it) {
    if (!it) return '<div class="emp ent"><h2 class="d">Nothing waits on <b>you</b><span class="k">.</span></h2><p class="bd">' + nApproved + ' approved. Each goes out exactly as you approved it. If a single word has to change, it comes back to you first.</p></div>';
    var gaps = openGaps(it);
    return '<div class="ent" id="iw"><button type="button" class="back" id="back"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M11 3.5 5.5 9l5.5 5.5"/></svg>All items</button>' +
      '<header class="ih"><p class="pl s"><img src="' + fav(it.dom) + '" alt="" width="24" height="24"><span class="w">' + E(it.type) + '</span><span class="m">' + E(it.dom) + '</span></p><h2 class="d">' + E(it.place) + '</h2>' + (it.why ? '<p class="bd why">' + E(it.why) + '</p>' : '') + '</header>' +
      '<div class="ig"><article class="doc" id="doc" aria-label="Draft for ' + E(it.place) + '"><p class="tip s m"><span class="dk">Point at a line to see its source.</span><span class="ph">Tap a line to see its source.</span>' + (gaps ? ' ' + (gaps === 1 ? 'One gap needs' : gaps + ' gaps need') + ' your words.' : '') + '</p>' + docHtml(it) +
      '<div class="srcm">' + srcStrip(it) + '</div></article><aside class="mg" aria-live="polite"><div class="card" id="card">' + srcStrip(it) + '<div class="act" id="act"><p class="s m">Point at a line and its source quote shows here.</p></div></div></aside></div>' +
      '<div class="bar">' + folderBtn('foldm') + '<button type="button" class="btn" id="ok"' + (gaps ? ' aria-disabled="true"' : '') + '>' + (gaps ? (gaps === 1 ? 'Add your words to 1 gap' : 'Add your words to ' + gaps + ' gaps') : E(it.cta) + ' <span class="kc" aria-hidden="true">A</span>') + '</button>' +
      '<span class="hint s m"><span class="kc">J</span><span class="kc">K</span> line by line</span></div></div>'; }
  function render(view) { var it = byId(sel), v = view || (WIDE() ? 'both' : (sel ? 'item' : 'list'));
    root.innerHTML = '<div class="rv ' + v + '"><aside class="lp" aria-label="Items to review">' + listHtml() + '</aside><section class="iv">' + (v === 'list' ? '' : itemHtml(it)) + '</section></div>';
    wireList(); if (v !== 'list' && it) wireItem(it); if (!it && v !== 'list') { var b = $('#back'); if (b) b.onclick = toList; } }
  function wireList() { $$('.row', root).forEach(function (b) { b.onclick = function () { open(b.dataset.id, true); }; }); $$('.fold', root).forEach(function (f) { f.onclick = openFolder; }); }
  function wireItem(it) {
    $$('.ln:not(.plain)', root).forEach(function (el) { el.onclick = function () { focusLine(el.dataset.k, true); }; el.onfocus = function () { if (WIDE()) focusLine(el.dataset.k); }; el.onmouseenter = function () { if (WIDE()) focusLine(el.dataset.k); }; });
    $$('.gap', root).forEach(function (el) { el.onclick = function () { fill(it, el.dataset.k); }; });
    $('#ok').onclick = approve; $('#back').onclick = toList;
    var first = $('.ln:not(.plain)', root); if (first && WIDE()) focusLine(first.dataset.k); else if (WIDE()) sizeAside(); }
  function sizeAside() { var d = $('#doc'), m = $('.mg'); if (d && m) m.style.height = d.offsetHeight + 'px'; }
  function focusLine(k, tap) { var it = byId(sel), el = $('.ln[data-k="' + k + '"]', root); if (!el || busy) return; A = k;
    $$('.ln.on', root).forEach(function (x) { x.classList.remove('on'); }); el.classList.add('on');
    if (WIDE()) { var c = $('#card'), a = $('#act'); a.innerHTML = quoteHtml(it, k); sizeAside();
      var y = el.getBoundingClientRect().top - $('.ig').getBoundingClientRect().top - 60, max = Math.max(0, $('#doc').offsetHeight - c.offsetHeight);
      c.style.transform = 'translateY(' + Math.max(0, Math.min(y, max)) + 'px)'; lit(a); return; }
    if (!tap) return; var p = el.closest('p'), open = p.nextElementSibling && p.nextElementSibling.classList.contains('inl') && p.nextElementSibling.dataset.k === k;
    $$('.inl', root).forEach(function (x) { x.remove(); }); if (open) { el.classList.remove('on'); return; }
    var box = document.createElement('div'); box.className = 'inl'; box.dataset.k = k; box.innerHTML = quoteHtml(it, k); p.after(box); lit(box);
    if (!RM) setTimeout(function () { box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 120); }
  function fill(it, k) { var l = lineOf(it, k);
    sheet(gapHtml(it, l, k), { label: 'Add your words', on: function (bx) { var t = $('textarea', bx); grow(t); $('[data-x]', bx).onclick = closeSheet;
      $('[data-save]', bx).onclick = function () { if (!t.value.trim()) { t.focus(); return; } setFill(it, k, t.value); closeSheet(); var y = scrollY; render(); scrollTo(0, y); };
      t.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('[data-save]', bx).click(); }); } }); }
  function open(id, push) { sel = id; A = null; if (!WIDE() && push) history.pushState({ id: id }, '', '?open=' + id); render(); scrollTo(0, 0); }
  function toList() { if (!WIDE() && history.state && history.state.id) { history.back(); return; } sel = WIDE() ? sel : null; render(); scrollTo(0, 0); }
  addEventListener('popstate', function (e) { sel = e.state && e.state.id || (WIDE() ? sel : null); render(); });
  function openFolder() { var ds = ITEMS.filter(function (x) { return S.done[x.id]; }); $$('.fold').forEach(function (f) { f.classList.add('open'); });
    sheet('<h3>Approved</h3>' + (ds.length ? '<ul class="alist s" style="margin-top:12px">' + ds.map(function (x) { return '<li><img class="fv" src="' + fav(x.dom) + '" width="16" height="16" alt=""><span class="w">' + E(x.place) + '</span><span class="m fp">' + S.done[x.id].at + (S.done[x.id].hash ? ', ' + fp(S.done[x.id].hash) : '') + '</span><span class="m ty">' + E(x.type) + '</span></li>'; }).join('') +
      '</ul><p class="s m" style="margin-top:12px">The code after each time is a fingerprint of the exact words you approved. Nothing is sent from the lab.</p>' : '<p class="bd" style="margin-top:8px">Nothing yet. Approve an item and it lands here.</p>'), { label: 'Approved' });
    var t = setInterval(function () { if (!$('#sh.on')) { clearInterval(t); $$('.fold').forEach(function (f) { f.classList.remove('open'); }); } }, 300); }
  function nextAfter(id) { var f = flat().filter(function (x) { return x.id !== id; }); return f[0]; }
  function approve() { var it = byId(sel); if (!it || busy) return;
    if (openGaps(it)) { var g = $('.gap', root); g.scrollIntoView({ block: 'center', behavior: RM ? 'auto' : 'smooth' }); setTimeout(function () { g.click(); }, RM ? 0 : 350); return; }
    busy = true; var at = clock(); S.done[it.id] = { at: at }; sha(plainText(it)).then(function (h) { S.done[it.id].hash = h; });
    $$('.ln.on', root).forEach(function (x) { x.classList.remove('on'); }); $$('.inl', root).forEach(function (x) { x.remove(); });
    var a = $('#act'); if (a) a.innerHTML = '<p class="s w">Approved, ' + at + '</p><p class="s bd" style="margin-top:6px">Every line checked against its source. These exact words are what goes out. In the lab nothing is sent.</p>';
    var b = $('#ok'); b.setAttribute('aria-disabled', 'true'); b.innerHTML = 'Approved';
    var ls = $$('.ln', root), step = RM ? 0 : Math.min(70, 900 / Math.max(1, ls.length));
    ls.forEach(function (x, i) { x.style.setProperty('--dl', (i * step) + 'ms'); x.classList.add('ok'); });
    var nx = nextAfter(it.id), fold = WIDE() ? $('#fold') : $('#foldm');
    var land = function () { nApproved++; $$('.fold').forEach(function (f) { var c = $('.cnt', f); c.textContent = nApproved; f.setAttribute('aria-label', 'Approved folder, ' + nApproved + ' items'); f.classList.remove('kick', 'open'); void f.offsetWidth; f.classList.add('kick'); }); };
    var finish = function () { busy = false; sel = nx ? nx.id : (WIDE() ? null : null); if (!WIDE() && history.state && history.state.id) history.replaceState(nx ? { id: nx.id } : null, '', nx ? '?open=' + nx.id : location.pathname); render(); scrollTo(0, 0); };
    if (RM) { setTimeout(function () { land(); $('#doc').style.opacity = 0; setTimeout(finish, 300); }, 400); return; }
    setTimeout(function () { fall(it, fold, land, finish); }, ls.length * step + 450); }
  function fall(it, fold, land, finish) { var doc = $('#doc'), r = doc.getBoundingClientRect(), fr = fold.getBoundingClientRect(), svgR = $('svg', fold).getBoundingClientRect();
    var d = document.createElement('div'); d.className = 'fdoc'; d.innerHTML = DOC(it); document.body.appendChild(d);
    var sx = Math.max(16, Math.min(innerWidth - 72, r.left + Math.min(r.width, innerWidth) / 2 - 28)), sy = Math.max(80, Math.min(innerHeight * .4, r.top + 40));
    var ex = svgR.left + svgR.width / 2 - 28, ey = svgR.top + svgR.height * .45 - 35;
    fold.classList.add('open'); doc.style.opacity = '.15';
    var midX = sx + (ex - sx) * .55, midY = Math.min(sy, ey) - 60;
    d.animate([{ transform: 'translate(' + sx + 'px,' + sy + 'px) scale(.4)', opacity: 0 }, { transform: 'translate(' + sx + 'px,' + sy + 'px) scale(1.15)', opacity: 1, offset: .22 },
      { transform: 'translate(' + sx + 'px,' + sy + 'px) scale(1.1) rotate(-4deg)', opacity: 1, offset: .38 },
      { transform: 'translate(' + midX + 'px,' + midY + 'px) scale(.8) rotate(8deg)', opacity: 1, offset: .66 },
      { transform: 'translate(' + ex + 'px,' + ey + 'px) scale(.36) rotate(0deg)', opacity: 1, offset: .92 }, { transform: 'translate(' + ex + 'px,' + (ey + 8) + 'px) scale(.3)', opacity: 0 }],
      { duration: 1500, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' }).finished.then(function () { d.remove(); setTimeout(finish, 260); });
    setTimeout(land, 1380); }
  addEventListener('keydown', function (e) { if ($('#sh.on') || /input|textarea/i.test(e.target.tagName || '')) return; var k = e.key.toLowerCase();
    if (k === 'a') { e.preventDefault(); approve(); }
    else if (k === 'j' || k === 'k' || e.key === 'ArrowDown' || e.key === 'ArrowUp') { var ls = $$('.ln:not(.plain),.gap', root); if (!ls.length) return; e.preventDefault();
      var i = ls.findIndex(function (x) { return x.dataset.k === A; }); i = Math.max(0, Math.min(ls.length - 1, i + (k === 'j' || e.key === 'ArrowDown' ? 1 : -1))); ls[i].focus(); if (ls[i].classList.contains('ln')) focusLine(ls[i].dataset.k); } });
  var lw = innerWidth; addEventListener('resize', function () { if (Math.abs(innerWidth - lw) < 60 || busy) return; lw = innerWidth; if (WIDE() && !sel) sel = flat()[0] && flat()[0].id; render(); });
  var q = new URLSearchParams(location.search); (q.get('skip') || '').split(',').filter(Boolean).forEach(function (id) { var it = byId(id); if (!it) return; S.done[id] = { at: '09:41' }; nApproved++; sha(plainText(it)).then(function (h) { S.done[id].hash = h; }); });
  sel = q.get('open') || (WIDE() && flat()[0] ? flat()[0].id : null); if (sel && !WIDE()) history.replaceState({ id: sel }, '', location.href);
  render();
  if (q.get('line') && WIDE()) { var ls = $$('.ln:not(.plain)', root); if (ls[+q.get('line')]) focusLine(ls[+q.get('line')].dataset.k); }
  if (q.get('tap')) { var lt = $$('.ln:not(.plain)', root)[+q.get('tap')]; if (lt) lt.click(); }
})();
