/* Review 3, Desk. Triage list on the left (Linear's single-key verbs above the draft), the draft on the right with the
   fact-checker's red pen left visible. Approving locks the exact words: they settle in turn and a receipt prints with a
   fingerprint of the text (SHA-256, computed here). Phones: the list, then the draft in a native-feeling sheet. */
(function () {
  var root = $('#app'), sel = null, edit = false, locking = false;
  var WIDE = function () { return matchMedia('(min-width:900px)').matches; };
  S.edit = {};
  var baseText = lineText; lineText = function (it, l, k) { var e = (S.edit[it.id] || {})[k]; return e != null ? e : baseText(it, l, k); };
  function groups() { var n = [], r = [], a = [], lt = [];
    ITEMS.forEach(function (it) { if (S.done[it.id]) a.push(it); else if (S.later[it.id]) lt.push(it); else if (openGaps(it)) n.push(it); else r.push(it); }); return [['Ready', r], ['Needs your words', n], ['Later', lt], ['Approved', a]]; }
  function flat() { return [].concat.apply([], groups().map(function (g) { return g[1]; })); }
  function status(it) { if (S.done[it.id]) return '<span class="chk"></span> ' + S.done[it.id].at; var g = openGaps(it); return g ? (g === 1 ? '1 gap' : g + ' gaps') : ''; }
  function list() { var gs = groups(), pending = gs[0][1].length + gs[1][1].length;
    var lat = gs[2][1].length;
    return (pending ? '<h1 class="d"><b class="num">' + pending + '</b> to approve<span class="k">.</span></h1><p class="sub s m">Tap one to read it and approve.</p>'
      : lat ? '<h1 class="d">Only <b>later</b> left<span class="k">.</span></h1><p class="sub s m">' + lat + ' set aside. Tap one when you are ready.</p>'
      : '<h1 class="d">All <b>approved</b><span class="k">.</span></h1><p class="sub s m">Each one goes out exactly as you approved it.</p>') + gs.filter(function (g) { return g[1].length; }).map(function (g) {
      return '<div class="gp"><p class="s m"><span>' + g[0] + '</span><span class="num">' + g[1].length + '</span></p>' + g[1].map(function (it) {
        return '<button type="button" class="row" data-id="' + it.id + '"' + (it.id === sel ? ' aria-current="true"' : '') + '><img class="fv" src="' + fav(it.dom) + '" width="16" height="16" alt=""><span class="pl">' + E(it.place) + '</span><span class="ty s m">' + E(it.type) + '</span><span class="st s m">' + status(it) + '</span></button>'; }).join('') + '</div>'; }).join(''); }
  function pen(it, t) { var n = function (x) { return String(x).toLowerCase().replace(/[^a-z0-9]/g, ''); }; return it.checks.filter(function (c) { return n(c.now) === n(t); })[0]; }
  function words(t) { return E(t).split(/(\s+)/).map(function (w) { return /^\s+$/.test(w) ? w : '<span class="w8">' + w + '</span>'; }).join(''); }
  function L(it, l, k) { var t = lineText(it, l, k), ed = (S.edit[it.id] || {})[k] != null;
    if (l.k === 'gap' && !t) return '<span class="gq"><span class="q s m">' + E(l.q) + '</span><textarea class="qi" rows="1" data-k="' + k + '" aria-label="' + E(l.q) + '" placeholder="Add ' + E(l.t) + '"></textarea></span>';
    var c = l.k !== 'gap' && !ed && pen(it, t);
    return '<span class="ln' + (ed || l.k === 'gap' ? ' ed' : '') + '" data-k="' + k + '"' + (edit && l.k !== 'v' ? ' contenteditable="true" spellcheck="true"' : '') + '>' + words(t) + '</span>' +
      (c ? '<span class="pen s"><s>' + E(c.was) + '</s><span class="bd" style="display:block;margin-top:4px">Fact-checker: ' + E(c.why) + '</span></span>' : '') + (ed ? ' <span class="s m">Your edit</span>' : l.k === 'gap' ? ' <span class="s m">Your words</span>' : ''); }
  function draft(it) { var h = '';
    if (it.subject) h += '<section class="pt"><p class="lb s m">Subject</p><p>' + it.subject.paras[0].map(function (l, li) { return L(it, l, 's.0.' + li); }).join(' ') + '</p></section>';
    it.parts.forEach(function (p, pi) { h += '<section class="pt"><p class="lb s m">' + E(p.label) + '</p>' + p.paras.map(function (para, ai) { return '<p>' + para.map(function (l, li) { return L(it, l, key(pi, ai, li)); }).join(' ') + '</p>'; }).join('') + '</section>'; });
    return h; }
  function detail(it) { if (!it) return '<div class="emp"><h2 class="d">Nothing waits on <b>you</b><span class="k">.</span></h2><p class="bd" style="margin-top:16px">Everything here is approved or set for later.</p></div>';
    var done = S.done[it.id], gaps = openGaps(it), n = 0; eachLine(it, function (l) { if (l.refs.length) n++; });
    var srcs = it.sources.length, rw = it.checks.length;
    var cta = done ? (next() ? '<button type="button" class="btn" data-a="next">Next draft <span class="kc" aria-hidden="true">J</span></button>' : '') :
      '<button type="button" class="btn" data-a="ok"' + (gaps ? ' aria-disabled="true"' : '') + '>' + (gaps ? (gaps === 1 ? 'Add your words to 1 gap' : 'Add your words to ' + gaps + ' gaps') : E(it.cta) + ' <span class="kc" aria-hidden="true">A</span>') + '</button>' +
      '<button type="button" class="tb" data-a="edit">' + (edit ? 'Done editing' : 'Edit') + ' <span class="kc" aria-hidden="true">E</span></button><button type="button" class="tb" data-a="later">Later <span class="kc" aria-hidden="true">L</span></button>';
    return '<header class="dh"><p class="pl s"><img class="fv" src="' + fav(it.dom) + '" width="20" height="20" alt=""><span class="w">' + E(it.type) + '</span><span class="m">' + E(it.dom) + '</span></p><h2 class="d">' + E(it.place) + '</h2>' +
      '<p class="mt s m">' + (it.kind === 'form' ? 'Form read ' + E(it.read_at) + '. ' : '') + (n ? n + ' lines checked against ' + srcs + (srcs === 1 ? ' source' : ' sources') + (rw ? ', ' + rw + ' rewritten by the fact-checker.' : ', none rewritten.') : '') + '</p></header>' +
      (done ? receipt(it) : WIDE() ? '<div class="act">' + cta + '</div>' : '') + '<article class="doc' + (done ? ' lockd' : '') + '">' + draft(it) + (it.paid ? '<p class="s m" style="margin-top:24px">' + E(it.paid) + '</p>' : '') + '</article>' + (!done && !WIDE() ? '<div class="act">' + cta + '</div>' : '') +
      (edit ? '<p class="s m edn">An edited line becomes your words and loses its source link. The fact-checker reads it again before anything goes out.</p>' : ''); }
  function receipt(it) { var d = S.done[it.id]; return '<div class="rc" id="rc"><p class="hd"><span class="chk"></span><span class="w">Approved by you, ' + d.at + '</span></p><p class="s m">Fingerprint <span class="fp" id="fp">' + (d.hash ? fp(d.hash) : '') + '</span></p>' +
    '<p class="bd s">These exact words are locked. If one has to change, it comes back to you before anything goes out. In the lab nothing is sent.</p>' + (next() ? '<p style="margin-top:8px"><button type="button" class="btn" data-a="next">Next draft <span class="kc" aria-hidden="true">J</span></button></p>' : '') + '</div>'; }
  function next() { var f = flat().filter(function (x) { return !S.done[x.id] && !S.later[x.id]; }); return f.filter(function (x) { return x.id !== sel; })[0]; }
  function render(moved) { var it = ITEMS.filter(function (x) { return x.id === sel; })[0];
    root.innerHTML = '<div class="r3"><aside class="lst" aria-label="Drafts">' + list() + '</aside><section class="det det-wide" aria-live="polite">' + (WIDE() ? detail(it) : '') + '</section></div>';
    $$('.row', root).forEach(function (b) { b.onclick = function () { open(b.dataset.id); }; if (moved && b.dataset.id === moved) b.classList.add('mv'); });
    if (WIDE()) wire($('.det', root), it); }
  function wire(box, it) { if (!it) return;
    $$('[data-a]', box).forEach(function (b) { b.onclick = function () { act(b.dataset.a); }; });
    $$('textarea.qi', box).forEach(function (t) { grow(t); t.addEventListener('change', function () { if (t.value.trim()) { setFill(it, t.dataset.k, t.value); refresh(); } });
      t.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); t.blur(); } }); });
    $$('.ln[contenteditable=true]', box).forEach(function (el) { el.addEventListener('blur', function () { var v = el.textContent.trim(), k = el.dataset.k, l = lineOf(it, k);
      if (v && v !== baseText(it, l, k)) { (S.edit[it.id] = S.edit[it.id] || {})[k] = v; } }); }); }
  function lineOf(it, k) { if (k.indexOf('s.') === 0) return it.subject.paras[0][+k.split('.')[2]]; var a = k.split('.').map(Number); return it.parts[a[0]].paras[a[1]][a[2]]; }
  function refresh() { var y = scrollY; if (WIDE()) render(); else { render(); openSheet(); } scrollTo(0, y); }
  function openSheet() { var it = ITEMS.filter(function (x) { return x.id === sel; })[0]; if (!it) return;
    if ($('#sh.on')) { var bx = $('#sh .bx'); bx.innerHTML = '<div class="det">' + detail(it) + '</div>'; wire(bx, it); return; }
    sheet('<div class="det">' + detail(it) + '</div>', { label: it.place, on: function (bx) { wire(bx, it); } }); }
  function open(id) { sel = id; edit = false; if (WIDE()) { render(); var d = $('.det'); if (d && d.getBoundingClientRect().top < 0) scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }); } else { render(); openSheet(); } }
  function box() { return WIDE() ? $('.det', root) : $('#sh .bx'); }
  function act(a) { var it = ITEMS.filter(function (x) { return x.id === sel; })[0]; if (!it || locking) return;
    if (a === 'next') { var n = next(); if (n) open(n.id); return; }
    if (a === 'later') { S.later[it.id] = 1; var nx = next(); edit = false; if (nx) { sel = nx.id; } render(it.id); if (!WIDE()) closeSheet(); return; }
    if (a === 'edit') { if (S.done[it.id]) return; var b = box(); if (edit) $$('.ln[contenteditable=true]', b).forEach(function (el) { el.blur(); }); edit = !edit; refresh(); if (edit) { var f = $('.ln[contenteditable=true]', box()); if (f) f.focus(); } return; }
    if (a === 'ok') { if (S.done[it.id]) return; if (openGaps(it)) { var t = $('textarea.qi', box()); if (t) { t.scrollIntoView({ block: 'center', behavior: RM ? 'auto' : 'smooth' }); t.focus(); } return; }
      if (edit) { $$('.ln[contenteditable=true]', box()).forEach(function (el) { el.blur(); }); edit = false; }
      lock(it); } }
  function lock(it) { locking = true; var at = clock(); S.done[it.id] = { at: at };
    sha(plainText(it)).then(function (h) { S.done[it.id].hash = h;
      var b = box(), doc = $('.doc', b), ws = $$('.w8', doc), pts = $$('.pt', doc), step = RM ? 0 : Math.min(18, 900 / Math.max(1, ws.length));
      $$('textarea', b).forEach(function (t) { t.disabled = true; }); $$('[data-a]', b).forEach(function (x) { x.setAttribute('aria-disabled', 'true'); });
      ws.forEach(function (w, i) { w.style.transitionDelay = (i * step) + 'ms'; }); pts.forEach(function (p, i) { p.style.setProperty('--dl', (ws.length * step * (i + 1) / pts.length) + 'ms'); });
      doc.classList.add('lockd');
      setTimeout(function () { var r = document.createElement('div'); r.innerHTML = receipt(it); var ac = $('.act', b); ac.replaceWith(r.firstChild);
        $$('#rc [data-a]', b).forEach(function (x) { x.onclick = function () { act(x.dataset.a); }; }); var rc = $('#rc', b); if (rc && rc.getBoundingClientRect().top < 0 || rc.getBoundingClientRect().bottom > innerHeight) rc.scrollIntoView({ block: 'nearest', behavior: RM ? 'auto' : 'smooth' });
        var lst = $('.lst', root); lst.innerHTML = list(); $$('.row', lst).forEach(function (x) { x.onclick = function () { open(x.dataset.id); }; if (x.dataset.id === it.id) x.classList.add('mv'); });
        locking = false; }, RM ? 0 : ws.length * step + 500); }); }
    addEventListener('keydown', function (e) { if ($('#sh.on') && WIDE()) return; if (/input|textarea/i.test(e.target.tagName || '') || e.target.isContentEditable) return; var k = e.key.toLowerCase();
    if (k === 'j' || k === 'k' || e.key === 'ArrowDown' || e.key === 'ArrowUp') { var f = flat(), i = f.findIndex(function (x) { return x.id === sel; }); i = Math.max(0, Math.min(f.length - 1, i + (k === 'j' || e.key === 'ArrowDown' ? 1 : -1))); e.preventDefault(); if (k === 'j' && S.done[sel] && next()) return open(next().id); open(f[i].id); var r = $('.row[data-id="' + f[i].id + '"]'); if (r && WIDE()) r.focus({ preventScroll: true }); }
    else if (k === 'a') { e.preventDefault(); act('ok'); } else if (k === 'e') { e.preventDefault(); act('edit'); } else if (k === 'l') { e.preventDefault(); act('later'); } });
  var lw = innerWidth; addEventListener('resize', function () { if (Math.abs(innerWidth - lw) < 60) return; lw = innerWidth; closeSheet(); render(); });
  var q = new URLSearchParams(location.search); (q.get('skip') || '').split(',').filter(Boolean).forEach(function (id) { var it = ITEMS.filter(function (x) { return x.id === id; })[0]; S.done[id] = { at: '09:41' }; sha(plainText(it)).then(function (h) { S.done[id].hash = h; }); });
  sel = q.get('id') || (WIDE() ? flat()[0].id : null); render();
  if (q.get('open') && !WIDE()) { sel = q.get('open'); openSheet(); }
})();
