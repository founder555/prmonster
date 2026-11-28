/* Review 2, Deck. One card per draft, shown the way the recipient will see it (an email as an email, a listing as a listing).
   Swipe right or press the button to approve: the card seals shut with a red seal and drops into the Approved pile. */
(function () {
  var root = $('#app'), busy = false, sealedN = 0;
  function queue() { return ITEMS.filter(function (it) { return !S.done[it.id] && !S.later[it.id]; }); }
  function L(it, l, k) { if (l.k === 'gap') { var v = (S.fill[it.id] || {})[k]; return v ? '<span class="ln" tabindex="0" role="button" data-k="' + k + '">' + E(v) + '</span>' : '<button type="button" class="gap" data-k="' + k + '">Add ' + E(l.t) + '</button>'; }
    var s = l.refs.length; return '<span class="ln' + (s ? '' : ' plain') + '"' + (s ? ' tabindex="0" role="button"' : '') + ' data-k="' + k + '">' + E(l.t) + '</span>'; }
  function paras(it, pi) { return it.parts[pi].paras.map(function (para, ai) { return '<p>' + para.map(function (l, li) { return L(it, l, key(pi, ai, li)); }).join(' ') + '</p>'; }).join(''); }
  function pi(it, k) { for (var i = 0; i < it.parts.length; i++) if (it.parts[i].key === k) return i; return -1; }
  function body(it) {
    if (it.kind === 'email') { var b = pi(it, 'body');
      return '<dl class="mh s"><dt>From</dt><dd>' + E(D.subject.person) + '</dd><dt>To</dt><dd>' + E(it.to || it.place) + '</dd><dt>Subject</dt><dd class="w">' + it.subject.paras[0].map(function (l, li) { return L(it, l, 's.0.' + li); }).join(' ') + '</dd></dl><div class="mb">' + paras(it, b) + '</div>'; }
    if (it.kind === 'listing') { var nm = pi(it, 'name'), tg = pi(it, 'tagline'), rest = it.parts.map(function (p, i) { return i; }).filter(function (i) { return i !== nm && i !== tg; }), h = '';
      h += '<div class="ls"><img src="' + fav('aloya.cy') + '" alt=""><div><p class="nm">' + paras(it, nm).replace(/<\/?p>/g, '') + '</p><p class="bd">' + (tg >= 0 ? paras(it, tg).replace(/<\/?p>/g, '') : '') + '</p></div></div>';
      rest.forEach(function (i) { var p = it.parts[i]; if (p.key === 'category') h += '<span class="cat">' + paras(it, i).replace(/<\/?p>/g, '') + '</span>';
        else if (p.key === 'contact') h += '<div class="lk2 s bd">' + paras(it, i) + '</div>'; else h += '<div class="lbody">' + (p.key === 'maker_comment' ? '<p class="s m">' + E(p.label) + '</p>' : '') + paras(it, i) + '</div>'; });
      return h; }
    return it.parts.map(function (p, i) { return '<div class="fr"><p class="q s m">' + E(p.label) + (p.reused ? ' <span class="sim">Reused from your TechIsland draft</span>' : '') + '</p>' +
      p.paras.map(function (para, ai) { return '<p>' + para.map(function (l, li) { return l.k === 'v' ? '<span>' + E(l.t) + '</span>' : L(it, l, key(i, ai, li)); }).join(' ') + '</p>'; }).join('') + '</div>'; }).join('') +
      (it.paid ? '<p class="s m" style="margin-top:20px">' + E(it.paid) + '</p>' : ''); }
  function cardHtml(it) { return '<div class="card"><div class="ch"><img src="' + fav(it.dom) + '" alt=""><p class="t s"><span class="w">' + E(it.place) + '</span><span class="m">' + E(it.type) + '</span></p></div>' +
    '<div class="cb">' + (it.why ? '<p class="why s m">' + E(it.why) + '</p>' : '') + body(it) + '</div></div>'; }
  function render(rise) {
    var q = queue(), it = q[0], n = q.length, gaps = it ? openGaps(it) : 0;
    var top = '<div class="r2-top"><div><h1 class="d">' + (n ? '<b class="n">' + n + '</b> to approve<span class="k">.</span>' : 'All <b>sealed</b><span class="k">.</span>') + '</h1>' +
      (n ? '<p class="sub s m">Swipe right to approve, left for later. Tap a line for its source.</p>' : '') + '</div><button type="button" class="pile' + (sealedN ? ' has' : '') + '" id="pile" aria-label="Approved: ' + sealedN + '"><span class="dot" aria-hidden="true"></span>Approved <b id="pn">' + sealedN + '</b></button></div>';
    if (!it) { root.innerHTML = top + '<div class="fin"><span class="seal" style="display:block" aria-hidden="true"></span><p class="bd">' + sealedN + ' approved. Each one goes out with exactly the words you saw. If a word has to change, it comes back to you first.</p><p class="s" style="margin-top:24px"><button type="button" class="lnk" id="again">Start over</button></p></div>'; wireTop();
      $('#again').onclick = function () { S.done = {}; S.later = {}; sealedN = 0; render(true); }; return; }
    root.innerHTML = top + '<div class="deck" id="deck">' + (n > 2 ? '<div class="gh g2" aria-hidden="true"></div>' : '') + (n > 1 ? '<div class="gh g1" aria-hidden="true"></div>' : '') +
      '<div class="rev" aria-hidden="true"><span class="ra">Approve</span><span class="rl">Later</span></div><div class="cw" id="cw">' + cardHtml(it) + '</div></div>' +
      '<div class="acts"><button type="button" class="lnk s" id="later">Later</button><button type="button" class="btn" id="ok"' + (gaps ? ' aria-disabled="true"' : '') + '>' +
      (gaps ? (gaps === 1 ? 'Add your words to 1 gap' : 'Add your words to ' + gaps + ' gaps') : E(it.cta) + ' <span class="kc" aria-hidden="true">\u2192</span>') + '</button></div>' +
      '<p class="hint s m"><span class="dk"><span class="kc">\u2192</span> approve <span class="kc">\u2190</span> later. Click a line to see its source.</span></p>';
    wireTop(); wireCard(it);
    if (rise && !RM) { $('#cw').animate([{ transform: 'translateY(-10px) scale(.96)', opacity: .6 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.16,1,.3,1)' }); } }
  function wireTop() { $('#pile').onclick = function () { var ds = ITEMS.filter(function (x) { return S.done[x.id]; });
      sheet('<h3>Approved</h3>' + (ds.length ? '<ul class="list s" style="margin-top:12px">' + ds.map(function (x) { return '<li><img class="fv" src="' + fav(x.dom) + '" width="16" height="16" alt=""><span class="w">' + E(x.place) + '</span><span class="m">' + S.done[x.id].at + '</span><span class="fp m">' + (S.done[x.id].hash ? fp(S.done[x.id].hash) : '') + '</span></li>'; }).join('') + '</ul><p class="s m" style="margin-top:12px">The code after each one is a fingerprint of the exact words you approved. Nothing is sent from the lab.</p>' : '<p class="bd" style="margin-top:8px">Nothing yet. Approve a card and it lands here, sealed.</p>'), { label: 'Approved' }); }; }
  function wireCard(it) {
    $$('.ln:not(.plain)', root).forEach(function (el) { el.onclick = function (e) { if (dragged) return; var k = el.dataset.k, l = k.indexOf('s.') === 0 ? it.subject.paras[0][+k.split('.')[2]] : (function () { var a = k.split('.').map(Number); return it.parts[a[0]].paras[a[1]][a[2]]; })();
      sheet(l.k === 'gap' ? '<p class="s m">Your words</p><p style="margin-top:8px">' + E(lineText(it, l, k)) + '</p>' : sourceHtml(it, l, k), { label: 'Source', on: function (bx) { $$('.quote', bx).forEach(function (q) { setTimeout(function () { lit(q); }, RM ? 0 : 280); }); } }); }; });
    $$('.gap', root).forEach(function (el) { el.onclick = function () { fill(it, el.dataset.k); }; });
    $('#ok').onclick = function () { approve(); }; $('#later').onclick = function () { later(); };
    drag(it); }
  function firstGap(it) { var g = $('.gap', root); if (g) { g.scrollIntoView({ block: 'nearest', behavior: RM ? 'auto' : 'smooth' }); fill(it, g.dataset.k); } }
  function fill(it, k) { var a = k.split('.').map(Number), l = it.parts[a[0]].paras[a[1]][a[2]];
    sheet(gapHtml(it, l, k), { label: 'Add your words', on: function (bx) { var t = $('textarea', bx); grow(t); $('[data-x]', bx).onclick = closeSheet;
      $('[data-save]', bx).onclick = function () { if (!t.value.trim()) { t.focus(); return; } setFill(it, k, t.value); closeSheet(); var y = $('.cb') ? $('.cb').scrollTop : 0; render(false); if ($('.cb')) $('.cb').scrollTop = y; }; } }); }
  var dragged = false;
  function drag(it) { var cw = $('#cw'), card = $('.card', cw), ra = $('.rev .ra'), rl = $('.rev .rl'), x0 = null, y0 = 0, dx = 0, on = false, t0 = 0;
    cw.addEventListener('pointerdown', function (e) { if (e.button || e.target.closest('button,a,textarea')) return; x0 = e.clientX; y0 = e.clientY; dx = 0; on = false; dragged = false; t0 = performance.now(); });
    cw.addEventListener('pointermove', function (e) { if (x0 == null) return; var mx = e.clientX - x0, my = e.clientY - y0;
      if (!on) { if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.4) { on = true; dragged = true; cw.setPointerCapture(e.pointerId); cw.style.transition = 'none'; } else return; }
      dx = mx; cw.style.transform = 'translateX(' + dx + 'px) rotate(' + (dx / 40).toFixed(2) + 'deg)';
      var w = cw.offsetWidth; ra.style.opacity = dx > 150 ? 1 : 0; rl.style.opacity = dx < -120 ? 1 : 0;
      card.classList.toggle('go-ok', dx > w * .33); card.classList.toggle('go-l', dx < -w * .33); });
    function end(e) { if (x0 == null) return; x0 = null; if (!on) return; var w = cw.offsetWidth, v = dx / Math.max(1, performance.now() - t0);
      cw.style.transition = 'transform .35s cubic-bezier(.16,1,.3,1)'; ra.style.opacity = 0; rl.style.opacity = 0; card.classList.remove('go-ok', 'go-l');
      if (dx > w * .33 || v > .8) { if (openGaps(it)) { cw.style.transform = ''; firstGap(it); } else { cw.style.transform = ''; setTimeout(approve, 200); } }
      else if (dx < -w * .33 || v < -.8) { cw.style.transform = 'translateX(' + (-w * 1.2) + 'px) rotate(-6deg)'; setTimeout(later, 260); }
      else cw.style.transform = ''; setTimeout(function () { dragged = false; }, 50); }
    cw.addEventListener('pointerup', end); cw.addEventListener('pointercancel', end); }
  function approve() { var it = queue()[0]; if (!it || busy) return; if (openGaps(it)) return firstGap(it); busy = true;
    var at = clock(); sha(plainText(it)).then(function (h) { if (S.done[it.id]) S.done[it.id].hash = h; }); S.done[it.id] = { at: at };
    var cw = $('#cw'), card = $('.card', cw), pile = $('#pile'), okb = $('#ok'); okb.setAttribute('aria-disabled', 'true'); okb.textContent = 'Sealed';
    // the counters move the moment the card lands on the pile, not after the fly-out finishes
    var landed = false, land = function () { if (landed) return; landed = true; sealedN++; var pn = $('#pn'); pile.classList.add('has'); pile.classList.remove('kick'); void pile.offsetWidth; pile.classList.add('kick'); if (pn) pn.textContent = sealedN;
      pile.setAttribute('aria-label', 'Approved: ' + sealedN); var hn = $('.r2-top h1 .n'), left = queue().length; if (hn && left) hn.textContent = left; };
    var done = function () { land(); setTimeout(function () { busy = false; render(true); }, RM ? 0 : 380); };
    var ch = $('.ch', card), cb = $('.cb', card), t = $('.t', ch);
    var sealIt = function () { t.innerHTML = '<span class="w">' + E(it.place) + '</span><span class="m">Approved ' + at + '</span>'; var se = document.createElement('span'); se.className = 'seal'; se.setAttribute('aria-hidden', 'true'); ch.appendChild(se); ch.style.borderBottomColor = 'transparent'; card.classList.add('sealed'); };
    $$('.gh').forEach(function (g) { g.style.transition = 'opacity .3s'; g.style.opacity = 0; });
    if (RM) { sealIt(); return done(); }
    cb.style.overflow = 'hidden';
    cb.animate([{ height: cb.offsetHeight + 'px', minHeight: '0px', opacity: 1 }, { height: '0px', minHeight: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px' }], { duration: 480, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' }).finished.then(function () {
      sealIt();
      setTimeout(function () { var a = cw.getBoundingClientRect(), b = pile.getBoundingClientRect(), dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
        cw.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.08)', opacity: .2 }], { duration: 560, easing: 'cubic-bezier(.55,0,.7,.2)', fill: 'forwards' }).finished.then(done);
        setTimeout(land, 500); }, 650); }); }
  function later() { var it = queue()[0]; if (!it || busy) return; S.later[it.id] = 1; render(true); }
  addEventListener('keydown', function (e) { if ($('#sh.on') || /input|textarea/i.test(e.target.tagName || '')) return;
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'a') { e.preventDefault(); approve(); } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'l') { e.preventDefault(); later(); } });
  var q = new URLSearchParams(location.search); (q.get('skip') || '').split(',').filter(Boolean).forEach(function (id) { S.done[id] = { at: '09:41' }; sealedN++; });
  render(false);
})();
