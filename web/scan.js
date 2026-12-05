/* Scan theatre -> reveal gate -> free brief -> paywall. Every number and name rendered here comes from the API;
   locked content arrives from the server already redacted, so blurs only ever cover placeholder shapes. */
(function () {
  var PM = window.PM, $ = PM.$, $$ = PM.$$, esc = PM.esc;
  var id = location.pathname.split("/").pop();
  var hp = new URLSearchParams(location.hash.slice(1));
  var t = hp.get("t") || "";
  var justUnlocked = hp.get("u") === "1";
  if (justUnlocked) history.replaceState(null, "", location.pathname + (t ? "#t=" + t : ""));
  var H = t ? { "x-scan-token": t } : {};
  var DONE = ["succeeded", "partial", "failed", "cancelled", "expired"];
  var DESKS = ["identity", "coverage", "work_evidence", "opportunity", "comparable"];
  var STAGE_LINE = { intake: "Opening your file", identity: "Confirming who you are", coverage: "Reading the press", work_evidence: "Reading your work",
    opportunity: "Scanning for openings", comparable: "Studying your peers", quality: "Checking every source", strategy: "Matching you to destinations", result: "Writing your brief" };
  var data = null, revealed = false, startedAt = Date.now(), clockT = null, me = null;

  function api(path, opts) { opts = opts || {}; opts.headers = Object.assign({}, H, opts.headers || {}); return fetch("/api/scans/" + id + (path || ""), opts); }
  function load() { return api("").then(function (r) { if (!r.ok) throw r.status; return r.json(); }); }

  /* ---------------- Theatre ---------------- */
  function fmtClock(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function tickClock() { $("#clock").textContent = fmtClock(Date.now() - startedAt); }

  function renderTheatre(d) {
    var subj = d.brief && d.brief.content && d.brief.content.subject || d.scan.input_raw || "your file";
    var se = $("#th-subject"); if (se.textContent !== subj) se.textContent = subj;
    var ev = d.events || [];
    var st = {}; DESKS.forEach(function (k) { st[k] = { state: "queued", line: null }; });
    var lastStage = "intake";
    ev.forEach(function (e) {
      if (e.kind === "progress" || e.kind === "result") lastStage = e.stage || lastStage;
      if (st[e.stage]) { var fin = e.data && e.data.state; st[e.stage].state = fin ? "done" : "working"; if (fin) st[e.stage].line = e.message; }
    });
    if (DONE.indexOf(d.scan.state) >= 0) DESKS.forEach(function (k) { st[k].state = "done"; });
    DESKS.forEach(function (k) {
      var li = $('.desk[data-desk="' + k + '"]'); if (!li) return;
      if (li.getAttribute("data-state") !== st[k].state) {
        li.setAttribute("data-state", st[k].state);
        li.querySelector(".desk__st b").textContent = st[k].state === "done" ? "Done" : st[k].state === "working" ? "Working" : "Queued";
        if (st[k].state === "done") { var i = li.querySelector(".desk__st i"); if (!i.innerHTML) i.innerHTML = PM.check; }
        var o = $('.obj[data-for="' + k + '"]'); if (o) { o.classList.toggle("is-lit", st[k].state === "done"); o.classList.toggle("is-work", st[k].state === "working"); }
      }
      var line = li.querySelector(".desk__line");
      if (st[k].line && line.getAttribute("data-l") !== st[k].line) { line.setAttribute("data-l", st[k].line); line.textContent = humanLine(k, st[k].line); line.classList.remove("settle"); void line.offsetWidth; line.classList.add("settle"); }
    });
    $("#th-stage").textContent = d.scan.state === "awaiting_information" ? "Waiting for you to pick" : (STAGE_LINE[lastStage] || "Working");
    var L = d.live || {};
    PM.count($('[data-k="mentions"]'), L.mentions); PM.count($('[data-k="profiles"]'), L.profiles); PM.count($('[data-k="work"]'), L.work);
    var m = $('[data-k="matched"]');
    if (L.matched != null) { m.classList.remove("is-wait"); PM.count(m, L.matched); }
    var seen = $("#seen"), outs = (L.outlets || []).slice(0, 8);
    if (outs.length) {
      var have = $$("li[data-h]", seen).map(function (x) { return x.getAttribute("data-h"); });
      var empty = seen.querySelector(".is-empty"); if (empty) empty.remove();
      outs.forEach(function (h) { if (have.indexOf(h) < 0) { var li = document.createElement("li"); li.setAttribute("data-h", h); li.className = "settle"; li.textContent = h; seen.appendChild(li); } });
    }
    var asking = d.scan.state === "awaiting_information", ask = $("#ask"); ask.hidden = !asking; $("#theatre").classList.toggle("is-asking", asking);
    var ctx = $("#ab-ctx"); if (!ctx.classList.contains("is-on") || ctx.getAttribute("data-s") !== subj) { ctx.setAttribute("data-s", subj); ctx.innerHTML = '<span class="rh__subj">' + esc(subj) + '</span><span class="rh__tag">Press Scan · live</span>'; ctx.classList.add("is-on"); }
    if (d.scan.state === "awaiting_information") renderCands(d.candidates || []);
    if (d.scan.state === "awaiting_information") $("#th-lede").textContent = "We paused to make sure we research the right person.";
  }
  function humanLine(k, s) {
    var m;
    if (k === "coverage" && (m = /^(\d+) pages mention the subject \(of (\d+) checked\)/.exec(s))) return m[2] + " pages checked for mentions";
    if (k === "work_evidence" && (m = /^(\d+) owned pages read/.exec(s))) return m[1] + " of your pages read";
    if (k === "opportunity" && (m = /^(\d+) candidate routes/.exec(s))) return m[1] + " openings to verify";
    return s.length > 80 ? s.slice(0, 78) + "…" : s;
  }

  var candKey = null, sentIdentity = false;
  function renderCands(cs) {
    var key = JSON.stringify(cs.map(function (c) { return c.url; })); if (key === candKey || sentIdentity) return; candKey = key;
    var ul = $("#cands");
    if (!cs.length) { ul.innerHTML = ""; $("#cand-none").hidden = true; $("#ask-f").hidden = false; $("#ask .ask__s").textContent = "We could not tell which page is yours, so we paused instead of guessing."; return; }
    ul.innerHTML = cs.map(function (c, i) {
      return '<li><button class="cand" type="button" data-i="' + i + '"><b>' + esc(c.name) + "</b>" + (c.what ? "<span>" + esc(c.what) + "</span>" : "") + "<small>" + esc(c.source) + '</small><i aria-hidden="true">→</i></button></li>';
    }).join("");
    $$(".cand", ul).forEach(function (b) { b.addEventListener("click", function () { b.classList.add("is-picked"); ul.classList.add("is-busy"); sendIdentity({ pick: +b.getAttribute("data-i") }, "Got it. Researching that one."); }); });
  }
  function sendIdentity(body, okMsg) {
    var m = $("#ask-m"); m.className = "field-msg"; m.textContent = "One moment…";
    api("/identity", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) {
        if (r.ok) { sentIdentity = true; m.textContent = okMsg; }
        else { m.textContent = "That did not go through. Try again."; m.className = "field-msg is-err"; $("#cands").classList.remove("is-busy"); $$(".cand.is-picked").forEach(function (x) { x.classList.remove("is-picked"); }); }
      });
  }
  $("#cand-none").addEventListener("click", function () { $("#cand-none").hidden = true; $("#cands").hidden = true; $("#ask-f").hidden = false; $("#ask-in").focus(); });
  $("#cand-skip").addEventListener("click", function () { sendIdentity({ skip: true }, "Continuing. Uncertain matches stay separate."); });
  $("#ask-f").addEventListener("submit", function (e) {
    e.preventDefault(); var v = $("#ask-in").value.trim(), m = $("#ask-m");
    if (!/^https?:\/\//i.test(v) && /\S+\.\S+/.test(v)) v = "https://" + v;
    if (!/^https?:\/\/\S+\.\S+/.test(v)) { m.textContent = "That doesn't look like a link. Try something like linkedin.com/in/you"; m.className = "field-msg is-err"; return; }
    sendIdentity({ url: v }, "Thanks. The desks are back at work.");
  });

  /* ---------------- Reveal v5: "The Debrief" ----------------
     Verdict frame (continues the control room) -> four chapter spreads -> the dark hire spread.
     Open findings render as paper; locked ones as sealed envelopes that show only what the server sent (type, channel, domain). */
  var ORIGIN = { earned_reported: ["Earned", "#E8201B"], earned_contributed: ["Earned, contributed", "#F2746F"], syndicated: ["Syndicated", "#B8B2A7"], paid: ["Paid", "#E0A33A"],
    owned: ["Owned", "#111111"], profile: ["Owned profile", "#6B6B6B"], directory: ["Directory", "#9A958C"], partner: ["Partner", "#C9C4BB"], unknown: ["Unlabelled", "#DDD8CF"] };
  function chip(origin, label) {
    var cls = /^earned/.test(origin) ? "chip--earned" : origin === "paid" ? "chip--paid" : "chip--owned";
    return '<span class="chip ' + cls + '"><i></i>' + esc(label || (ORIGIN[origin] || ORIGIN.unknown)[0]) + "</span>";
  }
  var OUT = { earned: "Earned feature", contributed: "Contributed article", owned: "Owned channel", directory: "Directory listing", award: "Award", podcast: "Podcast", list: "List", paid: "Paid placement", partner: "Partner", review: "Review platform", profile: "Profile", unknown: "Destination" };
  function outLabel(c) { return OUT[c] || (c ? String(c).replace(/_/g, " ").replace(/^./, function (x) { return x.toUpperCase(); }) : "Destination"); }
  var CHAN = { podcast_editorial: "Podcast", editorial: "Editorial", news: "News desk", newsletter: "Newsletter", community: "Community", directory: "Directory", award: "Award", list: "List", event: "Event", conference: "Conference", social: "Social", review: "Review site", blog: "Blog", magazine: "Magazine" };
  function chanLabel(c) { if (!c) return ""; var k = String(c); return CHAN[k] || k.replace(/_/g, " ").replace(/^./, function (x) { return x.toUpperCase(); }); }
  /* "Podcast · Earned feature" from the real output class and channel; drops unknowns and near-duplicates. */
  function destKind(x) {
    var o = x.output_class && x.output_class !== "unknown" ? outLabel(x.output_class) : "", ch = x.channel_type && x.channel_type !== "unknown" ? chanLabel(x.channel_type) : "";
    if (o && ch && o.slice(0, 6).toLowerCase() === ch.slice(0, 6).toLowerCase()) ch = "";
    return [o, ch].filter(Boolean).join(" \u00b7 ") || "Destination";
  }
  function ul(cls) { return justUnlocked ? cls + " unlock-in" : cls; }
  var WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
  function word(n, lower) { var w = WORDS[n] || String(n); return lower ? w.toLowerCase() : w; }
  function pl(n, one, many) { return n === 1 ? one : many; }
  function no(i) { return String(i + 1).padStart(2, "0"); }
  function art1(w) { return (/^[aeiou]/i.test(w) ? "an " : "a ") + esc(w); }
  var SEAL = '<span class="env__seal" aria-hidden="true"><img src="/a/obj-verified-hd.webp" alt="" width="54" height="54" loading="lazy"></span>';

  /* Press readiness: an estimate computed only from counts in this scan (same number for every viewer, same scan = same number). */
  function readiness(n) {
    var lg = function (x, full) { return Math.min(1, Math.log(1 + x) / Math.log(1 + full)); };
    var F = (n.confirmed ? 10 : 0) + Math.round(15 * lg(n.O, 12));
    var P = Math.round(25 * lg(n.E, 24));
    var S = Math.round(25 * Math.min(n.A, 3) / 3);
    var R = Math.round(25 * Math.min(n.D, 5) / 5);
    return { total: F + P + S + R, parts: [
      { k: "Findable", v: F, basis: (n.confirmed ? "Your site is confirmed" : "No confirmed site yet") + ", " + n.O + " " + pl(n.O, "page or profile", "pages and profiles") + " you own", how: (n.confirmed ? "Confirmed site 10" : "No confirmed site 0") + " + " + n.O + " owned pages and profiles (full marks at 12)", chips: n.hostsO },
      { k: "Proof", v: P, basis: n.E ? n.E + " earned " + pl(n.E, "mention", "mentions") + " verified" : "No earned mention verified yet", how: n.E + " verified earned mentions (full marks at 24)", chips: n.hostsE },
      { k: "Story", v: S, basis: n.A ? n.A + " " + pl(n.A, "angle", "angles") + " your evidence can carry" : "No angle supported yet", how: n.A + " angles backed by evidence (full marks at 3)", chips: [] },
      { k: "Reach", v: R, basis: n.D ? n.D + " " + pl(n.D, "place matches", "places match") + " your work" : "No place matched yet", how: n.D + " matched destinations (full marks at 5)", chips: [] } ] };
  }

  function render(d) {
    var c = d.brief.content, s = c.sections || {}, g = c.strategy || {}, free = d.access !== "anon";
    var dirs = g.directions || [], dests = g.destinations || [];
    var coverage = s.coverage || [], presence = s.presence || [], work = s.work || [];
    var all = [].concat(s.identity || [], coverage, presence, work);
    var U = {}; all.concat(s.route_evidence || [], s.comparables || []).forEach(function (x) { if (x && x.evidence_id && x.url) U[x.evidence_id] = x; });
    function cites(ids) { return (ids || []).filter(function (i) { return U[i] && PM.safeUrl(U[i].url); }).slice(0, 4).map(function (i, n) { return '<a class="cite" rel="nofollow noopener noreferrer" target="_blank" href="' + esc(PM.safeUrl(U[i].url)) + '" title="' + esc(U[i].claim) + '">' + (n + 1) + "</a>"; }).join(""); }
    function srcLink(u) { u = PM.safeUrl(u); return u ? '<a class="go" rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '" aria-label="Open source">' + PM.arrowOut + "</a>" : ""; }
    function hostOf(x) { return x.locked ? x.domain : PM.host(x.url); }
    function uniq(a) { var o = []; a.forEach(function (x) { if (x && o.indexOf(x) < 0) o.push(x); }); return o; }
    var subj = c.subject || d.scan.input_raw;
    var E = coverage.length, O = presence.length + work.length, D = dests.length, A = dirs.length;
    var conf = (s.identities && s.identities.confirmed) || [], unc = (s.identities && s.identities.uncertain) || [];
    var rowsE = coverage, rowsO = presence.concat(work);
    var hostsE = uniq(rowsE.map(hostOf)), hostsO = uniq(rowsO.map(hostOf)).filter(function (x) { return hostsE.indexOf(x) < 0; });
    var dur = fmtDur(d), day = fmtDay(d.scan.completed_at || d.scan.created_at), until = fmtUntil(d.scan.created_at);
    var open0 = dests[0] && !dests[0].locked ? dests[0] : null, a0 = dirs[0] && !dirs[0].locked ? dirs[0] : null;
    var pitch = c.pitch && !c.pitch.locked ? c.pitch : null, art = c.artifact && !c.artifact.locked ? c.artifact : null;
    var sealed = 0; [rowsE, rowsO, dests, dirs].forEach(function (l) { l.forEach(function (x) { if (x && x.locked) sealed++; }); });
    var sc = readiness({ confirmed: conf.length > 0, O: O, E: E, A: A, D: D, hostsE: hostsE, hostsO: hostsO });
    var qs = questions();

    /* Header context */
    var ctx = $("#ab-ctx"); ctx.innerHTML = '<span class="rh__subj">' + esc(subj) + '</span><span class="rh__ch" id="rh-ch">' + (free ? "Your press report" : "Press report \u00b7 preview") + "</span>"; ctx.classList.add("is-on");

    var h = '<article class="rp">';

    /* ---- Verdict frame ---- */
    var h1 = E === 0 ? esc(subj) + " isn\u2019t in the press yet." + '<span class="g"> ' + (D ? word(D) + " " + pl(D, "place", "places") + " could change that." : "Your firm starts there.") + "</span>"
      : esc(subj) + " has " + word(E, true) + " earned " + pl(E, "mention", "mentions") + "." + '<span class="g"> ' + (D ? word(D) + " more " + pl(D, "place", "places") + " could carry you next." : "Your firm finds the next ones.") + "</span>";
    var act = free
      ? '<button class="btn" type="button" data-go="' + (pitch ? "pitch" : "story") + '">' + (pitch ? "Read your first draft" : open0 ? "Write my first draft" : "Read your story") + ' <span class="arr">\u2192</span></button><button class="link small" type="button" data-pay style="border:0;background:none;cursor:pointer;padding:0;font-weight:600">Hire your PR firm</button>'
      : '<form id="vfs-f" novalidate style="width:100%"><div class="field"><input id="vfs-em" type="email" autocomplete="email" placeholder="Your email" aria-label="Email address" required><button class="btn">Save my report <span class="arr">\u2192</span></button></div><p class="field-msg" id="vfs-m" aria-live="polite"></p></form>' +
        '<p class="vf__note">Free. One-tap link by email, no password. ' + (sealed ? sealed + " " + pl(sealed, "finding opens", "findings open") + " when you save." : "") + "</p>";
    h += '<header class="vf" id="vf"><div class="vf__l">' +
      '<div class="mast"><span><i class="dot"></i>Press report</span><span>' + esc(day) + '</span><span class="mast__r">' + (free ? "Saved to your account" : "Preview") + "</span></div>" +
      '<h1 class="rp-h1">' + h1 + "</h1>" +
      '<p class="rp-stand">Five desks read ' + (E + O) + " " + pl(E + O, "page", "pages") + " on the public record" + (dur ? " in " + dur : "") + ". Here is what exists, where you belong, and the story to lead with.</p>" +
      '<div class="vf__act">' + act + "</div>" +
      '<dl class="ledger">' + led(E, "Earned", "Written by others") + led(O, "Owned", "Your site and profiles") + led(D, "Matched", D ? (free ? "First one open" : "Sealed until saved") : "Radar keeps looking", true) + "</dl></div>" +
      '<div class="vst" id="vst"><div class="vst__top"><div><p class="vst__l">Filed in</p><b class="vst__t">' + esc(dur || "1:00") + "</b></div>" +
      '<p class="pill' + (free ? "" : " is-red") + '"><i aria-hidden="true"></i>' + (free ? "Saved \u00b7 yours to keep" : sealed + " sealed \u00b7 save to open") + "</p></div>" +
      '<div class="vst__mid"><div class="ring" role="img" aria-label="Press readiness, estimated ' + sc.total + ' out of 100">' + ringSvg(sc.total) +
      '<div class="ring__c"><b class="ring__n" data-to="' + sc.total + '">0<small>/100</small></b><p class="ring__l">Press readiness<span>Estimate</span></p></div></div>' +
      '<ul class="sig">' + sc.parts.map(function (p) { return "<li><b>" + p.k + "</b><em>" + p.v + "<small>/25</small></em><span class=\"bar\"><span style=\"width:" + (p.v * 4) + '%"></span></span><p>' + esc(p.basis) + "</p>" +
        (p.chips.length ? '<span class="chips">' + p.chips.slice(0, 3).map(function (x) { return "<span>" + esc(x) + "</span>"; }).join("") + "</span>" : "") + "</li>"; }).join("") + "</ul></div>" +
      trackHtml(d) + '<div class="vst__foot"><button class="howb" type="button" aria-expanded="false" aria-controls="how"><i aria-hidden="true">+</i>How we worked this out</button>' +
      (hostsE.length ? '<div class="vst__seen"><p>Seen on</p><ul>' + hostsE.slice(0, 6).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>" : "") + "</div>" +
      '<div class="how" id="how" hidden><p>Counted from the evidence in this scan, not generated. The same scan always gives the same number; it moves when the record does.</p><ul>' +
        sc.parts.map(function (p) { return "<li><b>" + p.k + "</b><span>" + esc(p.how) + "</span><em>" + p.v + "</em></li>"; }).join("") + "</ul></div></div></header>";

    /* ---- 01 The record ---- */
    var mix = {}; rowsE.concat(rowsO).forEach(function (x) { var o = x.origin || "unknown"; mix[o] = (mix[o] || 0) + 1; });
    var idRows = (s.identity || []).filter(function (x) { return x.claim; }).slice(0, 2).map(function (x) { var m = /^([^:]{2,24}):\s*(.+)$/.exec(x.claim); return m ? [m[1], esc(m[2])] : ["On record", esc(x.claim)]; });
    if (conf.length) idRows.push(["Confirmed", conf.map(function (i) { return esc(i.value || (i.kind === "domain" ? "Your domain" : i.kind)); }).join(", ") + (unc.length && free ? "<small>" + unc.length + " possible " + pl(unc.length, "match", "matches") + " kept separate until you confirm: " + esc(uniq(unc.map(function (u) { return PM.host(u.url) || u.kind; })).slice(0, 2).join(", ")) + "</small>" : "")]);
    var m1 = "";
    if (idRows.length) m1 += '<div><p class="mod__t">Who we found<a class="link small" href="/#scan" style="font-weight:500">Not you? Scan a page about you</a></p><ul class="idl">' + idRows.map(function (r) { return "<li><span>" + esc(r[0]) + "</span><b>" + r[1] + "</b></li>"; }).join("") + "</ul></div>";
    if (E + O) m1 += '<div><p class="mod__t">Where you appear<span>' + (hostsE.length ? "Earned in ink, owned in grey" : "All yours so far") + '</span></p><div class="split" role="img" aria-label="Earned versus owned">' + Object.keys(ORIGIN).filter(function (k) { return mix[k]; }).map(function (k) { return '<span style="flex:' + mix[k] + ";background:" + ORIGIN[k][1] + '"></span>'; }).join("") +
      '</div><ul class="key">' + Object.keys(ORIGIN).filter(function (k) { return mix[k]; }).map(function (k) { return '<li><i style="background:' + ORIGIN[k][1] + '"></i>' + esc(ORIGIN[k][0]) + " <b>" + mix[k] + "</b></li>"; }).join("") + "</ul>" +
      '<ul class="outlets" style="margin-top:22px">' + hostsE.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + hostsO.slice(0, 6).map(function (x) { return '<li class="o-own">' + esc(x) + "</li>"; }).join("") + "</ul></div>";
    if (rowsE.length) m1 += '<div><p class="mod__t">Written about you<span>' + rowsE.length + "</span></p>" + rowsHtml(rowsE, free ? 6 : 4) + "</div>";
    if (rowsO.length) m1 += '<div><p class="mod__t">Yours<span>' + rowsO.length + "</span></p>" + rowsHtml(rowsO, free ? 3 : 2) + "</div>";
    m1 += '<div><p class="mod__t">How your file was built<span>' + esc(dur ? "Finished in " + dur : "Five desks") + "</span></p>" + logHtml(d) + "</div>";
    h += spread(1, "The record", "obj-newspaper-hd", E ? word(E) + " " + pl(E, "piece", "pieces") + " written about you." : "No one has written about you yet.",
      E ? (O ? O + " more you published yourself." : "") : (O ? "Everything we found, you published." : "That is what your firm goes after."),
      free ? "Every line links to its source. Labels say who published it: earned, owned or paid." : "Sources and labels are visible. The lines are sealed until you save.", "", m1);

    /* ---- 02 Where you belong ---- */
    var lockedDests = dests.map(function (x, i) { return [x, i]; }).filter(function (p) { return p[0].locked; });
    var m2 = "";
    if (!free) m2 += saveCard();
    if (open0) m2 += placeCard(open0);
    if (lockedDests.length) m2 += '<div><p class="mod__t">' + (open0 ? "Sealed in your campaign" : "Sealed until you save") + "<span>" + lockedDests.length + '</span></p><div class="envs">' + lockedDests.map(function (p) {
      var x = p[0];
      return env(p[1], destKind(x), free ? "Name, why it fits and a first draft" : "The name, why it fits you, and what it needs", free ? "Open with Starter" : "Save to open");
    }).join("") + "</div>" + (free ? '<p class="envnote">Your firm opens every match, rechecks rules and deadlines, and drafts each one for your approval.</p>' : "") + "</div>";
    if (!D) m2 += '<p class="sp__p" style="margin:0">No place matched strongly enough in this pass. Radar rechecks daily once your firm runs.</p>';
    var gapsReal = (c.gaps || []).filter(function (x) { return typeof x === "string"; });
    if (free && gapsReal.length) m2 += '<div><p class="mod__t">Before your first move<span>' + gapsReal.length + '</span></p><ul class="gapl">' + gapsReal.map(function (x, i) { return "<li><span>" + no(i) + "</span>" + esc(x) + "</li>"; }).join("") + "</ul></div>";
    h += spread(2, "Where you belong", "obj-mic-hd", D ? word(D) + " " + pl(D, "place fits", "places fit") + " your work." : "Nothing matched yet.",
      D ? (open0 ? (D > 1 ? "The first one is open." : "It\u2019s open.") : "They\u2019re sealed in your report.") : "Your firm keeps looking.",
      "Matched to what we verified about you. Rules, fees and deadlines are rechecked before anything goes out.", "paper", m2);

    /* ---- 03 Your story ---- */
    var m3 = "";
    if (a0) {
      var ev = (a0.evidence_ids || []).filter(function (k) { return U[k]; }).slice(0, 3);
      m3 += '<div class="angle ' + ul("") + '"><p class="evhead">Angle 01 \u00b7 the story to lead with</p><h3>' + esc(a0.headline) + "</h3><p>" + esc(a0.why) + cites(a0.evidence_ids) + "</p>" +
        (ev.length ? '<div style="margin-top:24px"><p class="evhead">The evidence</p><ul class="evl">' + ev.map(function (k) { var e = U[k], u = PM.safeUrl(e.url); return "<li>" + esc(e.claim) + (u ? '<a rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '">' + esc(PM.host(u)) + " " + PM.arrowOut + "</a>" : "") + "</li>"; }).join("") + "</ul></div>" : "") + "</div>";
      if (qs.length) m3 += needHtml();
      m3 += '<div id="pitch-slot">' + (pitch ? pitchHtml(pitch, open0) : open0 ? draftCard(open0) : "") + "</div>";
      m3 += '<div><div class="packrow"><div><h4>Evidence pack \u00b7 free</h4><p>An outline and the proof you can already show, built from what we verified.</p></div><button class="btn btn--ghost btn--sm" type="button" data-pack' + (art ? " data-open" : "") + ">" + (art ? "Open the evidence pack" : "Build my evidence pack") + "</button></div>" +
        '<div id="pack-slot"' + (art ? " hidden" : "") + ">" + (art ? packHtml(art) : "") + "</div></div>";
      var moreA = dirs.slice(1).filter(function (x) { return x.locked; }).length;
      if (moreA) m3 += '<div><p class="mod__t">More angles<span>' + moreA + '</span></p><div class="envs">' + dirs.slice(1).map(function (x, i) { return env(i + 1, "Angle", "A headline and the evidence behind it", "Open with Starter"); }).join("") + "</div></div>";
    } else if (A) {
      m3 += '<div class="env env--wide" data-unlock>' + SEAL + '<div class="env__top"><span>Sealed \u00b7 drafted for you</span></div><div class="env__body"><span class="env__k">Your lead story, and a first draft already written' + (dests[0] && dests[0].output_class ? " for " + art1(outLabel(dests[0].output_class).toLowerCase()) : "") + ".</span>" +
        "<ul><li><b>01</b>The angle an editor or host could run, with the evidence behind it</li><li><b>02</b>Questions only you can answer, which your firm writes into the draft</li><li><b>03</b>A first draft in your voice, waiting for your approval</li>" + (A > 1 ? "<li><b>04</b>" + (A - 1) + " more " + pl(A - 1, "angle", "angles") + " for your campaign</li>" : "") + "</ul>" +
        '<button class="btn" type="button">Save to open it <span class="arr">\u2192</span></button></div></div>';
    } else m3 += '<p class="sp__p" style="margin:0">Not enough verified evidence for an angle yet. Your firm builds one with you.</p>';
    h += spread(3, "Your story", "obj-link-hd", a0 || A ? "The story to lead with." : "Your story starts here.", a0 ? "In your words, placed for you." : A ? "Written, and sealed for you." : "", a0 ? "Answer what only you know and your firm rewrites the draft with your words. Nothing is sent without your approval." : "", "", m3);

    /* ---- 04 Your first week ---- */
    var nm = g.next_move;
    var W = [
      { st: "now", eta: "Today \u00b7 you", t: "Your first move", p: nm && !nm.locked ? esc(nm.action) : "", seal: nm && nm.locked ? "Written for you \u00b7 save to read" : "", none: !nm },
      { st: pitch ? "done" : "", eta: pitch ? "Ready now" : "About 30 seconds", t: open0 ? "Your draft for " + esc(open0.name) + ", in your voice" : "Your first draft, in your voice", p: pitch ? "Read it above. Fill the highlighted brackets, or answer the questions and redraft." : "Grounded only in what we verified. Figures we could not verify become [brackets] for you to fill.", btn: free && open0 && !pitch ? '<button class="btn btn--ink btn--sm" type="button" data-pitch>Draft it now <span class="arr">\u2192</span></button>' : "" },
      { st: "", eta: "After your approval", tag: "Pro", t: "Sent for you, with follow-ups", p: "One tap to approve. Your firm sends it, follows up, and logs every reply." },
      { st: "", eta: "Every week", tag: "Starter", t: "Radar rechecks " + (D ? "your " + D + " " + pl(D, "match", "matches") + " and finds new ones" : "for places that fit"), p: "Journalist requests, podcasts, awards, lists and directories, matched to what is verified about you." },
      { st: "", eta: "When it lands", tag: "Starter", t: "Placement Proof", p: "The live link, verified and saved. AI-answer citations tracked on Pro." } ].filter(function (x) { return !x.none; });
    var m4 = '<ol class="wk">' + W.map(function (x) {
      return '<li class="' + (x.st === "done" ? "is-done" : x.st === "now" ? "is-now" : "") + '"><span class="wk__dot">' + (x.st === "done" ? PM.check : "") + "</span><div><p class=\"wk__eta\">" + x.eta + (x.tag ? ' <span class="chip">' + x.tag + "</span>" : "") + "</p><h4>" + x.t + "</h4>" + (x.p ? "<p>" + x.p + "</p>" : "") +
        (x.seal ? '<span class="sealbar" data-unlock><i>' + PM.lockIcon + "</i>" + x.seal + "</span>" : "") + (x.btn || "") + "</div></li>"; }).join("") + "</ol>";
    h += spread(4, "Your first week", "obj-chart-hd", "Your first week.", "Most of it runs without you.", "Times are for the firm\u2019s own work. Coverage is never guaranteed; every result is shown with its live link.", "paper", m4);

    /* ---- 05 Hire your PR firm (dark) ---- */
    var POW = [["Press Scan", "Every mention, profile and gap, found in about a minute.", "Done", true], ["Opportunity Radar", "Directories, showcases, awards, podcasts, calls for experts and lists matched to you daily.", "Starter"],
      ["Story Engine", "Stories, listings, applications and bylines drafted in your voice from your real work.", free ? "1 free" : "Starter"], ["Journalists", "Emails to journalists drafted for you, sent only once you approve each one.", "Pro"],
      ["Placement Proof", "Every feature, listing, quote and earned link verified with the live link.", "Starter"], ["Credibility Builder", "Profiles, directories and owned pages brought up to standard.", "Starter"]];
    var srcList = all.filter(function (x) { return x; });
    var m5 = '<ul class="powers">' + POW.map(function (p, i) { return '<li><span class="pn">' + no(i) + "</span><b>" + esc(p[0]) + "<small" + (p[3] ? ' class="is-done"' : "") + ">" + esc(p[2]) + "</small></b><span>" + esc(p[1]) + "</span></li>"; }).join("") + "</ul>" +
      '<div class="tiers"><div class="tierc"><div class="tierc__n">Starter</div><p class="tierc__p">$25<small>/ month</small></p><p>Listings, applications, articles, podcasts and stories drafted in your words, up to 3 a day, ready to approve, plus profile upgrades and Placement Proof.</p><button class="btn btn--light" type="button" data-pay>Reserve Starter</button></div>' +
      '<div class="tierc tierc--pro"><div class="tierc__n">Pro<span class="chip chip--earned"><i></i>The full firm</span></div><p class="tierc__p">$100<small>/ month</small></p><p>Everything in Starter, more of it, and faster: up to 5 a day and 80 a month, worked twice a day and first in line, rapid reaction, AI-citation tracking, emails to journalists, and up to 5 workspaces.</p><button class="btn" type="button" data-pay>Reserve Pro <span class="arr">\u2192</span></button></div></div>' +
      '<p class="terms">Paid plans open soon and reserving is free. No guaranteed coverage. Nothing goes out without your approval. Cancel anytime.</p>' +
      (srcList.length ? '<details class="srcs"><summary>All ' + srcList.length + " " + pl(srcList.length, "source", "sources") + ' behind this report<i aria-hidden="true">+</i></summary><ol>' + srcList.map(function (x, i) {
        var u = x.locked ? null : PM.safeUrl(x.url), hst = x.locked ? (x.domain || "Sealed source") : (PM.host(x.url) || "Source");
        return "<li><span>" + no(i) + "</span><span><b>" + (u ? '<a rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '">' + esc(hst) + "</a>" : esc(hst)) + "</b><small>" + (x.locked ? "Line sealed until you save" : esc(String(x.claim || "").slice(0, 140))) + "</small></span>" + chip(x.origin, x.label) + "</li>"; }).join("") + "</ol></details>" : "");
    h += '<section class="sp sp--dark dark" id="hire"><div class="sp__in"><div class="sp__aside"><div class="sp__emb"><img src="/a/obj-verified-hd.webp" alt="" width="76" height="76" loading="lazy"></div><p class="sp__n"><b>05</b>Hire your PR firm</p>' +
      '<h2 class="sp__h">This was one scan.<span class="g"> Your firm runs it every week.</span></h2><p class="sp__p">It finds where you belong, writes it in your words, places it and proves what lands. You approve everything before it goes out.</p></div>' +
      '<div class="sp__main">' + m5 + "</div></div>" +
      '<div class="rfoot"><div>' + (c.disclaimers || []).map(function (x) { return '<p class="disc">' + esc(x) + "</p>"; }).join("") + '<p class="disc"><b>Kept privately until ' + esc(until) + ", then deleted.</b> \u00a9 2026 PRmonster</p></div><nav><a href=\"/#scan\">New scan</a><a href=\"/account\" id=\"rf-acc\">" + (me ? "Account" : "Sign in") + "</a></nav></div></section>";
    h += "</article>";

    var R = $("#reveal"); R.innerHTML = h;
    document.body.classList.add("is-report");
    wire(d);

    function spread(n, label, obj, ink, grey, para, tone, body) {
      return '<section class="sp' + (tone ? " sp--" + tone : "") + '" id="ch-' + n + '" data-ch="' + no(n - 1) + " " + esc(label) + '"><div class="sp__in"><div class="sp__aside rise"><div class="sp__emb"><img src="/a/' + obj + '.webp" alt="" width="76" height="76" loading="lazy"></div><p class="sp__n"><b>' + no(n - 1) + "</b>" + esc(label) + '</p><h2 class="sp__h">' + esc(ink) + (grey ? '<span class="g"> ' + esc(grey) + "</span>" : "") + "</h2>" +
        (para ? '<p class="sp__p">' + esc(para) + "</p>" : "") + '</div><div class="sp__main rise">' + body + "</div></div></section>";
    }
    function led(n, l, sub, red) { return '<div><dt>' + esc(l) + '</dt><dd class="lv' + (red ? " is-red" : "") + '" data-to="' + (+n || 0) + '">0</dd><dd class="ls">' + esc(sub) + "</dd></div>"; }
    function ringSvg(v) { var r = 88, C = 2 * Math.PI * r, off = C * (1 - v / 100), a = (v / 100) * 2 * Math.PI;
      return '<svg viewBox="0 0 200 200" aria-hidden="true"><circle class="tr" cx="100" cy="100" r="' + r + '" fill="none" stroke-width="12"/><circle class="ar" cx="100" cy="100" r="' + r + '" fill="none" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + C.toFixed(1) + '" data-off="' + off.toFixed(1) + '"/>' +
        '<circle class="tip" cx="' + (100 + r * Math.cos(a)).toFixed(1) + '" cy="' + (100 + r * Math.sin(a)).toFixed(1) + '" r="4.5" style="opacity:0;transition:opacity .4s 1.4s"/></svg>'; }
    function rowsHtml(list, cap) {
      return '<ul class="rows">' + list.map(function (x, i) {
        var hide = i >= cap ? " hidden data-more" : "";
        if (x.locked) return '<li class="row" data-unlock' + hide + '><span class="row__src">' + esc(x.domain || "Source") + '</span><span class="row__txt"><span class="sealbar"><i>' + PM.lockIcon + '</i>Line sealed \u00b7 save to read</span></span><span class="row__end">' + chip(x.origin, x.label) + "</span></li>";
        return '<li class="row ' + ul("") + '"' + hide + '><span class="row__src">' + esc(PM.host(x.url) || "Source") + (x.source_title ? '<small class="meta">' + esc(String(x.source_title).replace(/[\uD800-\uDFFF\u2600-\u27BF\uFE0F]/g, "").trim().slice(0, 48)) + "</small>" : "") + '</span><span class="row__txt">' + esc(x.claim) + '</span><span class="row__end">' + chip(x.origin, x.label) + srcLink(x.url) + "</span></li>";
      }).join("") + "</ul>" + (list.length > cap ? '<button class="more" type="button" data-more-b>Show all ' + list.length + " <span>\u2193</span></button>" : "");
    }
    function env(i, kind, sub, cta) { return '<div class="env" data-unlock>' + SEAL + '<div class="env__top"><b>' + no(i) + "</b><span>Sealed</span></div><div class=\"env__body\"><span class=\"env__k\">" + esc(kind) + '</span><span class="env__s">' + esc(sub) + '</span><span class="env__cta">' + esc(cta) + " <span>\u2192</span></span></div></div>"; }
    function saveCard() {
      return '<div class="save-c" id="savep"><img src="/a/obj-link-hd.webp" alt="" width="80" height="80"><div><h3>Save your report to break the seals.</h3><p>Free. We email you a one-tap link, no password. You land back here with your first match, your story and a first draft open.</p></div>' +
        '<form id="savep-f" novalidate><div class="field"><input id="savep-em" type="email" autocomplete="email" placeholder="you@yourdomain.com" aria-label="Email address" required><button class="btn">Save my report <span class="arr">\u2192</span></button></div><p class="field-msg" id="savep-m" aria-live="polite"></p></form></div>';
    }
    function placeCard(x) {
      var url = PM.safeUrl(x.url), ch = chanLabel(x.channel_type);
      return '<div class="place ' + ul("") + '"><div class="place__top"><span class="place__no">01 \u00b7 Open</span><span style="display:flex;gap:6px;flex-wrap:wrap">' + chip(x.output_class === "paid" ? "paid" : x.output_class === "earned" ? "earned_reported" : "owned", outLabel(x.output_class)) + (ch ? '<span class="chip">' + esc(ch) + "</span>" : "") + "</span></div><h3>" + esc(x.name) + "</h3><p>" + esc(x.fit_reason) + cites(x.evidence_ids) + "</p>" +
        '<dl class="facts">' + (x.missing_proof ? "<dt>Still needed</dt><dd>" + esc(x.missing_proof) + "</dd>" : "") + (x.access ? "<dt>Access</dt><dd>" + esc(x.access) + "</dd>" : "") + "<dt>Status</dt><dd>" + esc(x.note || "Candidate") + "</dd></dl>" +
        '<div class="acts"><button class="btn btn--ink btn--sm" type="button" data-pitch>' + (pitch ? "Read the first draft" : "Draft it for me") + ' <span class="arr">\u2192</span></button>' + (url ? '<a class="link small" rel="nofollow noopener noreferrer" target="_blank" href="' + esc(url) + '">Their guidelines</a>' : "") + "</div></div>";
    }
    function questions() {
      var out = [], seen = {};
      function add(q, why) { q = String(q || "").trim(); if (!q || seen[q] || out.length >= 3) return; seen[q] = 1; out.push({ q: q, why: why }); }
      if (a0 && a0.question) add(a0.question, "Angle 01 needs this to stand up.");
      if (open0 && open0.missing_proof) add("What can you share for " + open0.name + "?", "Still needed: " + open0.missing_proof);
      if (art) (art.questions || []).forEach(function (q) { add(q, "From your evidence pack."); });
      return out;
    }
    function needHtml() {
      var saved = {}; try { saved = JSON.parse(localStorage.getItem("pm_ans_" + id) || "{}"); } catch (e) {}
      (c.answers || []).forEach(function (x) { if (x && x.q && !saved[x.q]) saved[x.q] = x.a; });
      return '<div class="need" id="need"><div class="need__h"><div><h3>Your firm needs you.</h3><p>Only you can answer these. Your words go straight into the draft, so it sounds like you and stays true.</p></div></div><div class="qs">' +
        qs.map(function (x, i) { return '<div class="q"><div class="q__top"><span>' + no(i) + '</span><label for="q' + i + '">' + esc(x.q) + "</label><small>" + esc(x.why) + '</small></div><textarea id="q' + i + '" data-q="' + esc(x.q) + '" placeholder="A few sentences, in your words" maxlength="600">' + esc(saved[x.q] || "") + "</textarea></div>"; }).join("") +
        '</div><div class="need__f"><button class="btn btn--ink btn--sm" type="button" id="redraft" disabled>' + (pitch ? "Rewrite my draft with these answers" : "Draft it with these answers") + ' <span class="arr">\u2192</span></button><span class="meta">Kept on this device until you send them. About 30 seconds.</span></div></div>';
    }
  }
  function draftCard(dest) { return '<div class="draft-c"><div><h3>Your draft for ' + esc(dest.name) + "</h3><p>One short draft in your voice, grounded only in what we verified. Free, about 30 seconds.</p></div><button class=\"btn btn--ink btn--sm\" type=\"button\" data-pitch>Draft my pitch <span class=\"arr\">\u2192</span></button></div>"; }
  /* ISO first; tolerate "Tue 2026-11-24 6:53 AM EET (UTC+02:00)" style stamps too. */
  function when(v) { var t = Date.parse(v); if (!isNaN(t)) return t; var m = /(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?.*?UTC([+-]\d{2}):?(\d{2})/.exec(String(v || "")); if (!m) return NaN;
    var hh = +m[2] % 12 + (m[5] === "PM" ? 12 : 0); if (!m[5]) hh = +m[2]; return Date.parse(m[1] + "T" + String(hh).padStart(2, "0") + ":" + m[3] + ":" + (m[4] || "00") + m[6] + ":" + m[7]); }
  function fmtDay(iso) { var t = when(iso); if (isNaN(t)) return "Today"; return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }); }
  function fmtUntil(iso) { var t = when(iso); if (isNaN(t)) t = Date.now(); return new Date(t + 30 * 864e5).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }); }
  function fmtDur(d) { var a = when(d.scan.created_at), b = when(d.scan.completed_at); return !isNaN(a) && !isNaN(b) && b > a && b - a < 3600000 ? fmtClock(b - a) : ""; }
  /* The theatre's five desks, collapsed to a finished status track on the stage. */
  function trackHtml(d) {
    var t0 = when(d.scan.created_at), NAMES = { identity: "Identity", coverage: "Press", work_evidence: "Archive", opportunity: "Radar", comparable: "Benchmark" }, at = {};
    (d.events || []).forEach(function (e) { if (e.data && e.data.state && NAMES[e.stage]) at[e.stage] = when(e.created_at); });
    return '<ol class="trk" aria-label="Desks finished">' + DESKS.map(function (k) { var tt = at[k];
      return "<li><b>" + NAMES[k] + "</b><span>" + (!isNaN(t0) && tt && !isNaN(tt) ? fmtClock(tt - t0) : "Done") + "</span></li>"; }).join("") + "</ol>";
  }
  function logHtml(d) {
    var t0 = when(d.scan.created_at);
    var NAMES = { identity: "Identity", coverage: "Press", work_evidence: "Archive", opportunity: "Radar", comparable: "Benchmark" };
    var items = (d.events || []).filter(function (e) { return e.data && e.data.state && NAMES[e.stage]; }).slice(-5);
    if (!items.length) return '<p class="meta" style="margin:0">Five desks finished this scan.</p>';
    return '<ol class="log">' + items.map(function (e) { var tt = when(e.created_at);
      return "<li><time>" + (!isNaN(t0) && !isNaN(tt) ? fmtClock(tt - t0) : "") + "</time><b><i>" + PM.check + "</i>" + esc(NAMES[e.stage]) + "</b><span>" + esc(humanLine(e.stage, e.message)) + "</span></li>"; }).join("") + "</ol>";
  }

  function pitchHtml(p, dest, fresh) {
    var paras = String(p.body || "").split(/\n{2,}|\n/).filter(Boolean).map(function (x) { return "<p>" + esc(x).replace(/\[([^\]]{1,80})\]/g, "<mark>[$1]</mark>") + "</p>"; }).join("");
    return '<div class="letter' + (fresh ? " is-new" : "") + '" id="pitch"><div class="letter__mast"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" alt="PRmonster"><span style="display:flex;gap:6px;flex-wrap:wrap">' + (p.used_answers ? '<span class="chip chip--you"><i></i>With your answers</span>' : "") + '<span class="chip chip--draft"><i></i>Draft \u00b7 awaiting your approval</span></span></div>' +
      '<dl class="letter__to"><dt>To</dt><dd>' + esc(dest && dest.name || p.destination || "") + "</dd><dt>Subject</dt><dd>" + esc(p.subject) + "</dd></dl>" +
      '<div class="letter__body">' + paras + "</div>" +
      ((p.cites || []).length ? '<div style="margin-top:26px"><p class="evhead">Grounded in</p><ul class="evl">' + p.cites.map(function (e) { var u = PM.safeUrl(e.url); return "<li>" + esc(e.claim) + (u ? '<a rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '">' + esc(PM.host(u)) + " " + PM.arrowOut + "</a>" : "") + "</li>"; }).join("") + "</ul></div>" : "") +
      '<div class="letter__foot"><button class="btn btn--sm" type="button" data-pay data-why="send">Approve and send <span class="arr">\u2192</span></button><button class="btn btn--ghost btn--sm" type="button" id="copy-b">Copy draft</button><button class="btn btn--ghost btn--sm" type="button" data-pitch data-redraft>Redraft</button><span class="meta">Highlighted brackets are yours to fill. ' + esc(p.note || "") + "</span></div></div>";
  }
  function packHtml(A) {
    return '<div class="pack settle" id="pack"><p class="evhead">Evidence pack \u00b7 free</p><h4>' + esc(A.title) + '</h4><p class="small" style="margin:0;color:var(--body)">' + esc(A.angle) + '</p><div class="cols2">' +
      '<div><p class="evhead">What you can already show</p><ul class="evl">' + (A.can_show || []).map(function (x) { var u = PM.safeUrl(x.url); return "<li>" + esc(x.claim) + (u ? '<a rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '">' + esc(PM.host(u)) + " " + PM.arrowOut + "</a>" : "") + "</li>"; }).join("") + "</ul></div>" +
      '<div><p class="evhead">Outline</p><ol>' + (A.outline || []).map(function (o) { return "<li><span><b>" + esc(o.heading) + "</b>" + (o.needs_input ? ' <span class="chip chip--draft" style="height:20px;font-size:11px">needs your input</span>' : "") + "<br>" + esc(o.contents) + "</span></li>"; }).join("") + "</ol></div></div>" +
      '<p class="meta" style="margin:16px 0 0">' + esc(A.note || "") + "</p></div>";
  }

  function wire(d) {
    var free = d.access !== "anon";
    $$(".ledger .lv").forEach(function (n, i) { setTimeout(function () { PM.count(n, n.getAttribute("data-to")); }, PM.reduce ? 0 : 250 + i * 120); });
    var rn = $(".ring__n"), ar = $(".ring .ar"), tip = $(".ring .tip");
    if (rn) setTimeout(function () { var to = +rn.getAttribute("data-to"), t0 = performance.now(), dur = PM.reduce ? 0 : 1400;
      (function f(now) { var k = dur ? Math.min(1, (now - t0) / dur) : 1, e = 1 - Math.pow(1 - k, 3); rn.firstChild.nodeValue = String(Math.round(to * e)); if (k < 1) requestAnimationFrame(f); })(t0);
      ar.style.strokeDashoffset = ar.getAttribute("data-off"); if (tip) tip.style.opacity = "1"; }, PM.reduce ? 0 : 350);
    var hb = $(".howb"); if (hb) hb.addEventListener("click", function () { var o = hb.getAttribute("aria-expanded") === "true"; hb.setAttribute("aria-expanded", String(!o)); $("#how").hidden = o; });
    PM.rise($("#reveal"));
    $$("[data-more-b]").forEach(function (b) { b.addEventListener("click", function () { $$("[data-more]", b.previousElementSibling).forEach(function (r) { r.hidden = false; }); b.remove(); }); });
    $$("[data-go]").forEach(function (b) { b.addEventListener("click", function () { var k = b.getAttribute("data-go"), el = k === "pitch" ? $("#pitch") : $("#ch-3"); if (!pitchDone(d) && k !== "pitch" && $("#pitch-slot [data-pitch]")) { $("#pitch-slot [data-pitch]").click(); return; } if (el) el.scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "start" }); }); });
    $$("[data-unlock]").forEach(function (el) {
      var fn = function (e) { if (e.target.closest("a")) return; e.stopPropagation(); free ? openPay() : nudgeSave(); };
      el.addEventListener("click", fn); if (el.tagName !== "BUTTON") { el.setAttribute("tabindex", "0"); el.setAttribute("role", "button"); }
      el.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(e); } });
    });
    $$("#reveal [data-pay]").forEach(function (b) { b.addEventListener("click", function () { openPay(b.getAttribute("data-why")); }); });
    $$("[data-pack]").forEach(function (pb) { pb.addEventListener("click", function () {
      if (pb.hasAttribute("data-open")) { var sl = $("#pack-slot"); sl.hidden = !sl.hidden; pb.textContent = sl.hidden ? "Open the evidence pack" : "Hide the evidence pack"; if (!sl.hidden) $("#pack").scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "start" }); return; }
      busy(pb, "Building your evidence pack");
      api("/direction", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ index: 0 }) }).then(function (r) { return r.json().then(function (j) { return { r: r, j: j }; }); })
        .then(function (x) { if (x.r.ok && x.j.artifact) { $("#pack-slot").innerHTML = packHtml(x.j.artifact); $("#pack-slot").hidden = false; pb.setAttribute("data-open", ""); done(pb, "Hide the evidence pack"); $("#pack").scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "start" }); }
          else { done(pb, "Build my evidence pack"); PM.toast(x.r.status === 429 ? "One moment. Try again in a minute." : x.r.status === 403 ? "Save your report first." : "We could not build it just now. Try again."); } })
        .catch(function () { done(pb, "Build my evidence pack"); PM.toast("Network hiccup. Try again."); }); }); });
    wireNeed(d);
    wirePitch(d);
    wireProgress();
    if (!free) { wireSaveForm("#vfs-f", "#vfs-em", "#vfs-m"); wireSaveForm("#savep-f", "#savep-em", "#savep-m"); watchSave(); } else hideSave();
  }
  function pitchDone(d) { var p = d.brief.content.pitch; return !!(p && !p.locked); }
  function answers() { return $$("#need textarea").map(function (t) { return { q: t.getAttribute("data-q"), a: t.value.trim() }; }).filter(function (x) { return x.a.length >= 3; }); }
  function wireNeed(d) {
    var b = $("#redraft"); if (!b) return;
    var sync = function () { var a = answers(), o = {}; a.forEach(function (x) { o[x.q] = x.a; }); try { localStorage.setItem("pm_ans_" + id, JSON.stringify(o)); } catch (e) {} b.disabled = !a.some(function (x) { return x.a.length >= 12; }); };
    $$("#need textarea").forEach(function (t) { t.addEventListener("input", sync); }); sync();
    b.onclick = function () { runPitch(d, b, answers()); };
  }
  function runPitch(d, btn, ans) {
    var label = btn.textContent.replace(/\s*\u2192\s*$/, "");
    busy(btn, ans && ans.length ? "Writing your words in" : "Drafting in your voice");
    api("/pitch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(ans && ans.length ? { index: 0, answers: ans } : { index: 0 }) }).then(function (r) { return r.json().then(function (j) { return { r: r, j: j }; }); })
      .then(function (x) { if (x.r.ok && x.j.pitch) { d.brief.content.pitch = x.j.pitch; $("#pitch-slot").innerHTML = pitchHtml(x.j.pitch, (d.brief.content.strategy.destinations || [])[0], true);
          $$(".place [data-pitch]").forEach(function (b) { b.innerHTML = 'Read the first draft <span class="arr">\u2192</span>'; });
          var rd = $("#redraft"); if (rd) { done(rd, "Rewrite my draft with these answers"); wireNeed(d); }
          $$(".wk li:nth-child(2)").forEach(function (li) { li.className = "is-done"; var dot = li.querySelector(".wk__dot"); if (dot) dot.innerHTML = PM.check; var bb = li.querySelector(".btn"); if (bb) bb.remove(); });
          if (btn !== rd) done(btn, label); wirePitch(d); $("#pitch").scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "start" }); }
        else { done(btn, label); PM.toast(x.r.status === 429 ? "One moment. Try again in a minute." : x.r.status === 402 ? "More drafts open when you hire your firm." : "We could not draft it just now. Try again."); } })
      .catch(function () { done(btn, label); PM.toast("Network hiccup. Try again."); });
  }
  function wirePitch(d) {
    $$("[data-pitch]").forEach(function (tb) { tb.onclick = function () {
      if (pitchDone(d) && !tb.hasAttribute("data-redraft")) { var el = $("#pitch"); if (el) el.scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "start" }); return; }
      var t2 = $("#pitch-slot [data-pitch]") || tb;
      if (t2 !== tb) $("#pitch-slot").scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "center" });
      runPitch(d, t2, tb.hasAttribute("data-redraft") ? answers() : null);
    }; });
    $$("#pitch-slot [data-pay]").forEach(function (b) { b.onclick = function () { openPay("send"); }; });
    var cb = $("#copy-b"); if (cb) cb.onclick = function () { var p = $("#pitch"); var dd = $$(".letter__to dd", p); var txt = "Subject: " + (dd[1] ? dd[1].textContent : "") + "\n\n" + $$(".letter__body p", p).map(function (x) { return x.textContent; }).join("\n\n");
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { PM.toast("Draft copied."); }, function () { PM.toast("Select the text to copy it."); }); };
  }
  /* Header: reading progress hairline + current chapter name once past the verdict frame. */
  function wireProgress() {
    var bar = $("#rh-prog"), hd = $(".rh"), lab = $("#rh-ch"), vf = $("#vf"), chs = $$("#reveal [data-ch]"), base = lab ? lab.textContent : "", raf = 0;
    function f() { raf = 0; var y = window.scrollY, H = document.documentElement.scrollHeight - innerHeight; if (bar) bar.style.transform = "scaleX(" + (H > 0 ? Math.min(1, y / H) : 0) + ")";
      var past = vf && y > vf.offsetHeight * 0.6; hd.classList.toggle("is-reading", !!past); hd.classList.toggle("is-stuck", y > 4);
      var cur = null; chs.forEach(function (c) { if (c.getBoundingClientRect().top < innerHeight * 0.4) cur = c; });
      var hire = $("#hire"); if (hire && hire.getBoundingClientRect().top < innerHeight * 0.4) cur = null;
      if (lab) { var t = cur ? cur.getAttribute("data-ch") : base; if (lab.getAttribute("data-t") !== t) { lab.setAttribute("data-t", t); lab.innerHTML = cur ? "<b>" + esc(t.slice(0, 2)) + "</b> " + esc(t.slice(3)) : esc(t); } } }
    window.addEventListener("scroll", function () { if (!raf) raf = requestAnimationFrame(f); }, { passive: true }); f();
  }
  function busy(b, label) { b.disabled = true; b._h = b.innerHTML; b.innerHTML = '<span class="spinner' + (/ghost/.test(b.className) ? " spinner--ink" : "") + '"></span>' + esc(label) + "\u2026"; }
  function done(b, label) { b.disabled = false; b.innerHTML = esc(label) + (/btn--ink/.test(b.className) ? ' <span class="arr">\u2192</span>' : ""); }

  /* The floating save sheet appears only while the inline save card is out of view (signed-out visitors). */
  function watchSave() {
    var cards = ["#vf", "#savep"].map(function (q) { return $(q); }).filter(Boolean); if (!cards.length || !("IntersectionObserver" in window)) return;
    var vis = {}, past = false;
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { vis[e.target.id] = e.isIntersecting; }); sync(); }, { threshold: 0.12 });
    cards.forEach(function (c) { io.observe(c); });
    function sync() { var sent = $("#savep") && $("#savep").classList.contains("is-sent"); if (sent) { hideSave(); return; } var any = cards.some(function (c) { return vis[c.id]; }); if (!any && past) showSave(); else hideSave(); }
    window.addEventListener("scroll", function () { var p = window.scrollY > window.innerHeight * 0.9; if (p !== past) { past = p; sync(); } }, { passive: true });
  }

  /* ---------------- Save sheet (anonymous) ---------------- */
  var sheetT = null;
  function showSave() { var s = $("#save"); clearTimeout(sheetT); if (!s.hidden && s.classList.contains("is-open")) return; s.hidden = false; document.body.classList.add("has-sheet"); requestAnimationFrame(function () { requestAnimationFrame(function () { s.classList.add("is-open"); }); }); }
  function hideSave() { var s = $("#save"); if (s.hidden) return; s.classList.remove("is-open"); document.body.classList.remove("has-sheet"); clearTimeout(sheetT); sheetT = setTimeout(function () { s.hidden = true; }, 600); }
  function nudgeSave() { var p = $("#savep"); if (p) { p.scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "center" }); var i = $("#savep-em"); if (i) setTimeout(function () { i.focus({ preventScroll: true }); }, PM.reduce ? 0 : 450); p.classList.remove("settle"); void p.offsetWidth; p.classList.add("settle"); return; } var s = $("#save"); s.classList.remove("pulse"); void s.offsetWidth; if (!PM.reduce) s.classList.add("pulse"); $("#save-em") && $("#save-em").focus({ preventScroll: true }); }
  function wireSaveForm(fsel, esel, msel, boxSel) {
    var f = $(fsel); if (!f || f._w) return; f._w = true;
    f.addEventListener("submit", function (e) {
      e.preventDefault(); var em = $(esel).value.trim(), m = $(msel), b = f.querySelector("button"), lbl = b.innerHTML;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) { m.className = "field-msg is-err"; m.textContent = "That email does not look right."; return; }
      localStorage.setItem("pm_claim", JSON.stringify({ id: id, t: t }));
      b.disabled = true; b.innerHTML = '<span class="spinner"></span>Sending';
      fetch("/api/auth/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: em }) })
        .then(function (r) {
          if (r.ok) { $$("#save-in, #savep, #vfs-f").forEach(function (box) { box.classList.add("is-sent");
            box.innerHTML = box.id === "vfs-f" ? '<p class="settle" style="margin:0;font:600 16px/1.45 var(--sans)">Check your inbox. We sent a one-tap link to ' + esc(em) + '. It brings you back here with everything open.</p>' : box.id === "savep" ? '<img class="settle" src="/a/obj-verified-hd.webp" alt=""><div class="settle"><h3>Check your inbox.</h3><p>We sent a one-tap link to ' + esc(em) + ". It brings you right back here, with everything open.</p></div>"
              : '<div class="savep__top settle"><img src="/a/obj-verified-hd.webp" alt="" style="width:44px;height:auto"><div><h2 style="font:700 17px/1.25 var(--sans);margin:0">Check your inbox.</h2><p style="margin:4px 0 0;font-size:13px;color:var(--muted)">We sent a one-tap link to ' + esc(em) + ". It brings you right back here, unlocked.</p></div></div>"; }); }
          else { b.disabled = false; b.innerHTML = lbl; m.className = "field-msg is-err"; m.textContent = r.status === 429 ? "Too many emails right now. Try again in a few minutes." : "We could not send the email. Try again."; }
        }).catch(function () { b.disabled = false; b.innerHTML = lbl; m.className = "field-msg is-err"; m.textContent = "Network hiccup. Try again."; });
    });
  }
  wireSaveForm("#save-f", "#save-em", "#save-m");

  /* ---------------- Paywall (shared, in ui.js) ---------------- */
  function openPay(why) { PM.openPay(why); }

  /* ---------------- Flow ---------------- */
  function showError(kind) {
    clearInterval(clockT); document.body.classList.remove("is-theatre");
    $("#main").innerHTML = '<section class="wrap err"><p class="eyebrow"><span class="dot"></span>Press Scan</p><h1 class="display" style="font-size:clamp(44px,6vw,84px)">' +
      (kind === "link" ? "This link has <em>expired</em>" : "This scan <em>stopped early</em>") + '<span class="k">.</span></h1><p class="lede">' +
      (kind === "link" ? "Scan links are private and last 30 days. Run a fresh scan, it takes about a minute." : "Nothing was charged and nothing was sent. A fresh scan usually fixes it.") +
      '</p><a class="btn" href="/#scan">Run a fresh scan <span class="arr">→</span></a></section>';
  }
  function reveal(d) {
    if (["failed", "cancelled", "expired"].indexOf(d.scan.state) >= 0 && !d.brief) { showError("scan"); return; }
    revealed = true; clearInterval(clockT);
    var swap = function () { document.body.classList.remove("is-theatre"); $("#theatre").hidden = true; $("#reveal").hidden = false; render(d); window.scrollTo(0, 0); };
    if (document.startViewTransition && !PM.reduce && !justUnlocked) document.startViewTransition(swap); else swap();
  }
  function step() {
    return load().then(function (d) {
      data = d;
      if (d.scan.created_at) startedAt = Date.parse(d.scan.created_at) || startedAt;
      var finished = DONE.indexOf(d.scan.state) >= 0 && d.brief;
      if (!(finished && firstLoad)) { $("#theatre").classList.remove("is-boot"); renderTheatre(d); }
      if (finished) {
        if (d.access === "anon" && me && !d.viewer.claimed) return claim().then(function (ok) { if (ok) { justUnlocked = true; return load().then(reveal); } reveal(d); });
        if (revealed) return; return new Promise(function (r) { setTimeout(r, firstLoad ? 0 : 1100); }).then(function () { reveal(d); });
      }
      if (DONE.indexOf(d.scan.state) >= 0 && !d.brief) { showError("scan"); return; }
      firstLoad = false;
      return new Promise(function (r) { setTimeout(r, 2000); }).then(step);
    }, function (s) { if (s === 404) showError("link"); else return new Promise(function (r) { setTimeout(r, 3000); }).then(step); });
  }
  function claim() { return api("/claim", { method: "POST" }).then(function (r) { if (!r.ok && r.status === 409) PM.toast("This brief is saved to another account."); return r.ok; }, function () { return false; }); }
  var firstLoad = true;
  tickClock(); clockT = setInterval(tickClock, 1000);
  fetch("/api/me").then(function (r) { return r.ok ? r.json() : null; }, function () { return null; }).then(function (u) { me = u; PM.initPay({ scanId: id, me: u }); if (!u) { var na = $("#nav-acc"); if (na) na.textContent = "Sign in"; } }).then(step);
})();
