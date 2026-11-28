/* PRmonster lab Review: shared data helpers. D (review.json) is inlined by build_review.py. */
var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
function E(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function fav(d) { return 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(d); }
var ORDER = ['directory', 'pwa', 'journalist', 'podcast', 'showcase', 'program'];
var ITEMS = ORDER.map(function (id) { return D.items.filter(function (x) { return x.id === id; })[0]; });
var S = { done: {}, later: {}, fill: {} };
function key(pi, ai, li) { return pi + '.' + ai + '.' + li; }
function eachLine(it, f) { it.parts.forEach(function (p, pi) { p.paras.forEach(function (para, ai) { para.forEach(function (l, li) { f(l, key(pi, ai, li), p, pi); }); }); }); }
function openGaps(it) { var n = 0; eachLine(it, function (l, k) { if (l.k === 'gap' && !(S.fill[it.id] && S.fill[it.id][k])) n++; }); return n; }
function gapCount(it) { var n = 0; eachLine(it, function (l) { if (l.k === 'gap') n++; }); return n; }
function lineText(it, l, k) { return l.k === 'gap' ? ((S.fill[it.id] || {})[k] || '') : l.t; }
function plainText(it) { var out = []; if (it.subject) out.push('Subject: ' + it.subject.paras[0].map(function (l) { return l.t; }).join(' '));
  eachLine(it, function (l, k, p) { out.push(p.label + ': ' + lineText(it, l, k)); }); return out.join('\n'); }
function setFill(it, k, v) { (S.fill[it.id] = S.fill[it.id] || {})[k] = v.trim(); }
function src(it, n) { return it.sources.filter(function (s) { return s.n === n; })[0]; }
/* The source fact lights up: words of the quote that the drafted line uses are marked (shared content words, case and plural folded). */
var STOP = 'a an the and or of to in on at for with from by is are was were be it its this that as into one every your you our we i'.split(' ');
function stem(w) { w = w.toLowerCase().replace(/[^a-z0-9@.]/g, '').replace(/\.$/, ''); return w.length > 3 ? w.replace(/(ies|es|s)$/, '') : w; }
function lightQuote(q, line) { var keep = {}; String(line).split(/\s+/).forEach(function (w) { var s = stem(w); if (s && STOP.indexOf(s) < 0) keep[s] = 1; });
  var t = String(q).split(/(\s+)/), on = t.map(function (w) { var s = stem(w); return !/^\s+$/.test(w) && !!s && STOP.indexOf(s) < 0 && !!keep[s]; });
  // a run of lit words, bridging one short word between two lit ones, becomes one underlined phrase
  for (var i = 2; i < t.length - 2; i += 2) if (!on[i] && on[i - 2] && on[i + 2] && stem(t[i]).length <= 4) on[i] = true;
  var out = '', run = null, n = 0;
  for (var j = 0; j < t.length; j++) { var w = t[j], sp = /^\s+$/.test(w);
    if (!sp && on[j]) { if (run == null) { run = ''; } run += E(w); }
    else if (sp && run != null && on[j + 1]) run += w;
    else { if (run != null) { out += '<span class="hl" style="transition-delay:' + (RM ? 0 : (n++) * 90) + 'ms">' + run + '</span>'; run = null; } out += E(w); } }
  if (run != null) out += '<span class="hl" style="transition-delay:' + (RM ? 0 : n * 90) + 'ms">' + run + '</span>';
  return out; }
function lit(el) { if (!el) return; el.classList.remove('lit'); void el.offsetWidth; requestAnimationFrame(function () { el.classList.add('lit'); }); }
function sha(t) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (b) { return [].map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('').toUpperCase(); }); }
function fp(h) { return h.slice(0, 4) + ' ' + h.slice(4, 8) + ' ' + h.slice(8, 12); }
function clock() { return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
var LOGO = '<a class="lg" href="/app-brief" aria-label="PRmonster"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"></a>';
var WHO = '<span class="who"><img class="fv" src="' + fav('aloya.cy') + '" width="20" height="20" alt=""><b>Aloya CY</b></span>';
var LABNOTE = '<span class="sim">Lab</span><span>Real drafts for Aloya CY from our Pitch Desk. Nothing was sent, and approving here sends nothing.</span>';
var KIND_ASK = { listing: 'listing', form: 'listing', email: 'email', application: 'application' };
/* Bottom sheet (phones) or dialog (desktop). Drag the grabber or the top of the panel down to dismiss. */
function sheet(html, opts) { opts = opts || {}; var sh = $('#sh'); if (!sh) { sh = document.createElement('div'); sh.id = 'sh'; sh.className = 'sh'; sh.innerHTML = '<div class="scrim"></div><div class="pn" role="dialog" aria-modal="true" tabindex="-1"><span class="gr" aria-hidden="true"></span><div class="bx"></div></div>'; document.body.appendChild(sh);
    sh.querySelector('.scrim').onclick = function () { closeSheet(); }; var pn = sh.querySelector('.pn'), y0 = null, dy = 0;
    pn.addEventListener('touchstart', function (e) { if (pn.scrollTop > 0) return; y0 = e.touches[0].clientY; dy = 0; pn.style.transition = 'none'; }, { passive: true });
    pn.addEventListener('touchmove', function (e) { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); pn.style.transform = 'translateY(' + dy + 'px)'; }, { passive: true });
    pn.addEventListener('touchend', function () { if (y0 == null) return; pn.style.transition = ''; pn.style.transform = ''; if (dy > 90) closeSheet(); y0 = null; });
    addEventListener('keydown', function (e) { if (e.key === 'Escape' && sh.classList.contains('on')) { e.stopPropagation(); closeSheet(); } }, true); }
  sh._ret = document.activeElement; sh.querySelector('.bx').innerHTML = html; sh.querySelector('.pn').setAttribute('aria-label', opts.label || 'Details');
  sh.classList.add('on'); requestAnimationFrame(function () { requestAnimationFrame(function () { sh.classList.add('in'); }); });
  setTimeout(function () { var f = sh.querySelector('[autofocus]') || sh.querySelector('.pn'); f.focus({ preventScroll: true }); }, RM ? 0 : 60);
  if (opts.on) opts.on(sh.querySelector('.bx')); }
function closeSheet() { var sh = $('#sh'); if (!sh || !sh.classList.contains('on')) return; sh.classList.remove('in'); setTimeout(function () { sh.classList.remove('on'); if (sh._ret && sh._ret.focus) sh._ret.focus({ preventScroll: true }); }, RM ? 0 : 320); }
function grow(t) { var f = function () { t.style.height = 'auto'; var v = t.value, h;
    // an empty field is as tall as its placeholder, so a two-line hint is never clipped
    if (!v && t.placeholder) { t.value = t.placeholder; h = t.scrollHeight; t.value = ''; } else h = t.scrollHeight; t.style.height = Math.max(44, h + 2) + 'px'; }; t.addEventListener('input', f); setTimeout(f, 0); }
/* The source sheet: every quote behind a line, with the words the line uses lit. */
function sourceHtml(it, l, k) { var t = lineText(it, l, k);
  return '<p class="s m">Where this line comes from</p><p style="margin-top:8px">' + E(t) + '</p>' + l.refs.map(function (n) { var s = src(it, n);
    return '<div class="sq"><p class="s sqh"><img class="fv" src="' + fav(s.dom.split('/')[0]) + '" width="16" height="16" alt=""><span class="w">' + E(s.own ? 'Your words' : s.label) + '</span><a class="lnk m" href="' + E(s.url) + '" target="_blank" rel="noopener">' + E(s.dom) + '</a></p><p class="quote s">\u201c' + lightQuote(s.quote, t) + '\u201d</p></div>'; }).join(''); }
function gapHtml(it, l, k) { return '<p class="s m">Needs your words</p><h3 style="margin-top:8px">' + E(l.q) + '</h3><p class="s m" style="margin-top:8px">We will not write this for you. It goes in exactly as you type it.</p>' +
  '<textarea class="qi" rows="2" style="margin-top:16px" autofocus aria-label="' + E(l.q) + '" placeholder="Type your answer">' + E((S.fill[it.id] || {})[k] || '') + '</textarea>' +
  '<div style="display:flex;justify-content:flex-end;gap:16px;align-items:center;margin-top:16px"><button type="button" class="lnk s" data-x>Cancel</button><button type="button" class="btn" data-save style="height:44px;padding:0 20px">Add to draft</button></div>'; }
