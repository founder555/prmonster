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

  /* ---------------- Reveal: the press report (one reading column, five chapters) ---------------- */
  var ORIGIN = { earned_reported: ["Earned", "#E8201B"], earned_contributed: ["Earned, contributed", "#F2746F"], syndicated: ["Syndicated", "#B8B2A7"], paid: ["Paid", "#E0A33A"],
    owned: ["Owned", "#111111"], profile: ["Owned profile", "#6B6B6B"], directory: ["Directory", "#9A958C"], partner: ["Partner", "#C9C4BB"], unknown: ["Unlabelled", "#DDD8CF"] };
  function chip(origin, label) {
    var cls = /^earned/.test(origin) ? "chip--earned" : origin === "paid" ? "chip--paid" : "chip--owned";
    return '<span class="chip ' + cls + '"><i></i>' + esc(label || (ORIGIN[origin] || ORIGIN.unknown)[0]) + "</span>";
  }
  var OUT = { earned: "Earned feature", contributed: "Contributed article", owned: "Owned channel", directory: "Directory listing", award: "Award", podcast: "Podcast", list: "List", paid: "Paid placement", partner: "Partner", review: "Review platform" };
  function outLabel(c) { return OUT[c] || (c ? String(c).replace(/_/g, " ").replace(/^./, function (x) { return x.toUpperCase(); }) : "Destination"); }
  function ph(n, w) { var s = ""; for (var i = 0; i < n; i++) s += '<span class="ph" style="width:' + (w && w[i] || (60 + ((i * 37) % 38))) + '%"></span>'; return s; }
  function ul(cls) { return justUnlocked ? cls + " unlock-in" : cls; }
  var WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
  function word(n, lower) { var w = WORDS[n] || String(n); return lower ? w.toLowerCase() : w; }
  function pl(n, one, many) { return n === 1 ? one : many; }
  function no(i) { return String(i + 1).padStart(2, "0"); }

  function render(d) {
    var c = d.brief.content, s = c.sections || {}, g = c.strategy || {}, free = d.access !== "anon";
    var dirs = g.directions || [], dests = g.destinations || [];
    var coverage = s.coverage || [], presence = s.presence || [], work = s.work || [];
    var all = [].concat(s.identity || [], coverage, presence, work);
    var U = {}; all.concat(s.route_evidence || [], s.comparables || []).forEach(function (x) { if (x && x.evidence_id && x.url) U[x.evidence_id] = x; });
    function cites(ids) { return (ids || []).filter(function (i) { return U[i] && PM.safeUrl(U[i].url); }).slice(0, 4).map(function (i, n) { return '<a class="cite" rel="nofollow noopener noreferrer" target="_blank" href="' + esc(PM.safeUrl(U[i].url)) + '" title="' + esc(U[i].claim) + '">' + (n + 1) + "</a>"; }).join(""); }
    function srcLink(u) { u = PM.safeUrl(u); return u ? '<a class="go" rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '" aria-label="Open source">' + PM.arrowOut + "</a>" : ""; }
    var subj = c.subject || d.scan.input_raw;
    var E = coverage.length, O = presence.length + work.length, D = dests.length;
    var gaps = c.gaps || [];
    var conf = (s.identities && s.identities.confirmed) || [];
    var dur = fmtDur(d);
    var lockBtn = free ? "Hire your PR firm" : "Save my report";

    /* Header context */
    var ctx = $("#ab-ctx"); ctx.innerHTML = '<span class="rh__subj">' + esc(subj) + '</span><span class="rh__tag">' + (free ? "Your press report" : "Press report · preview") + "</span>"; ctx.classList.add("is-on");

    var h = '<article class="rp">';

    /* ---- Cover ---- */
    var h1 = E === 0 ? esc(subj) + " isn\u2019t in the press yet." + '<span class="g"> ' + (D ? word(D) + " " + pl(D, "place", "places") + " could change that." : "Your firm starts there.") + "</span>"
      : esc(subj) + " has " + word(E, true) + " earned " + pl(E, "mention", "mentions") + "." + '<span class="g"> ' + (D ? word(D) + " more " + pl(D, "place", "places") + " could carry you next." : "Your firm finds the next ones.") + "</span>";
    h += '<header class="cover rw">' +
      '<div class="mast"><span><i class="dot"></i>Press report</span><span>' + esc(fmtDay(d.scan.completed_at || d.scan.created_at)) + '</span><span class="mast__r">' + (free ? "Saved to your account" : "Preview") + "</span></div>" +
      '<h1 class="rp-h1">' + h1 + "</h1>" +
      '<p class="rp-stand">We read ' + (E + O) + " " + pl(E + O, "page", "pages") + " on the public record" + (dur ? " in " + dur : "") + ". Here is what already exists, where you could appear, and the story to lead with.</p>" +
      '<dl class="ledger">' + led(E, "Earned mentions", "Written by others") + led(O, "Pages you own", "Site, profiles and work") + led(D, "Places matched", D ? (free ? "First one open" : "Save to open") : "Radar keeps looking", true) + "</dl>" +
      '<a class="jump" href="#ch-1"><i>\u2193</i>Read your report</a></header>';

    /* ---- 01 Who we found ---- */
    var whoRows = (s.identity || []).filter(function (x) { return x.claim; }).slice(0, 3).map(function (x) {
      var m = /^([^:]{2,24}):\s*(.+)$/.exec(x.claim); return m ? [m[1], m[2]] : ["On record", x.claim]; });
    if (conf.length) whoRows.push(["Confirmed", conf.map(function (i) { return i.value || (i.kind === "domain" ? "Your domain" : i.kind); }).join(", ")]);
    h += chapter(1, "Who we found", conf.length ? "We confirmed it\u2019s you." : "We found you.", "Then we read everything with your name on it.", "",
      (whoRows.length ? '<ul class="who">' + whoRows.map(function (r) { return "<li><span>" + esc(r[0]) + "</span><b>" + esc(r[1]) + "</b></li>"; }).join("") + "</ul>" : "") +
      '<div class="blk"><p class="blk__t">How your file was built<span>' + esc(dur ? "Finished in " + dur : "Five desks") + "</span></p>" + logHtml(d) + "</div>");

    /* ---- 02 What already exists ---- */
    var rowsE = coverage, rowsO = presence.concat(work);
    var hostsE = uniq(rowsE.map(hostOf)), hostsO = uniq(rowsO.map(hostOf)).filter(function (x) { return hostsE.indexOf(x) < 0; });
    var mix = {}; rowsE.concat(rowsO).forEach(function (x) { var o = x.origin || "unknown"; mix[o] = (mix[o] || 0) + 1; });
    var h2b = E ? word(E) + " " + pl(E, "piece", "pieces") + " written about you." : "No one has written about you yet.";
    var h2g = E ? (O ? O + " more you published yourself." : "") : (O ? "Everything we found, you published yourself." : "That is exactly what your firm goes after.");
    h += chapter(2, "What already exists", h2b, h2g, "",
      (E + O ? '<div class="blk" style="margin-top:36px"><div class="split" role="img" aria-label="Earned versus owned">' + Object.keys(ORIGIN).filter(function (k) { return mix[k]; }).map(function (k) { return '<span style="flex:' + mix[k] + ";background:" + ORIGIN[k][1] + '"></span>'; }).join("") +
        '</div><ul class="key">' + Object.keys(ORIGIN).filter(function (k) { return mix[k]; }).map(function (k) { return '<li><i style="background:' + ORIGIN[k][1] + '"></i>' + esc(ORIGIN[k][0]) + " <b>" + mix[k] + "</b></li>"; }).join("") + "</ul></div>" : "") +
      (hostsE.length + hostsO.length ? '<div class="blk"><p class="blk__t">Where you appear<span>' + (hostsE.length ? "Earned in ink, yours in grey" : "All yours so far") + '</span></p><ul class="outlets">' +
        hostsE.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + hostsO.slice(0, 8).map(function (x) { return '<li class="o-own">' + esc(x) + "</li>"; }).join("") + "</ul></div>" : "") +
      (rowsE.length ? '<div class="blk"><p class="blk__t">Written about you<span>' + rowsE.length + "</span></p>" + rowsHtml(rowsE, 99) + "</div>" : "") +
      (rowsO.length ? '<div class="blk"><p class="blk__t">Yours<span>' + rowsO.length + "</span></p>" + rowsHtml(rowsO, 5) + "</div>" : "") +
      (!free && E + O ? lockline("Sources are visible. Save your report to read every line.", "Save my report") : ""));

    /* ---- 03 Where you could appear ---- */
    var open0 = dests[0] && !dests[0].locked ? dests[0] : null;
    var h3b = D ? word(D) + " " + pl(D, "place fits", "places fit") + " your work." : "No place matched strongly enough yet.";
    var h3g = D ? (open0 ? (D > 1 ? "The first one is open." : "It\u2019s open.") : "Save your report to see which.") : "Your firm keeps looking every day.";
    var body3 = "";
    if (!free) body3 += saveCard();
    if (open0) body3 += placeCard(open0);
    var lockedDests = dests.map(function (x, i) { return [x, i]; }).filter(function (p) { return p[0].locked; });
    if (lockedDests.length) body3 += '<div class="stack"' + (open0 || !free ? ' style="margin-top:' + (open0 ? 14 : 18) + 'px"' : "") + ">" + lockedDests.map(function (p) { return ghost(p[1], outLabel(p[0].output_class), free ? "Opens when you hire your firm" : "Name, fit and a drafted pitch"); }).join("") + "</div>" +
      (free ? lockline(lockedDests.length + " more " + pl(lockedDests.length, "match", "matches") + ". Your firm opens every one and works them weekly.", "Hire your PR firm") : "");
    var gapsReal = gaps.filter(function (x) { return typeof x === "string"; });
    if (free && gapsReal.length) body3 += '<div class="blk"><p class="blk__t">Before you pitch<span>' + gapsReal.length + '</span></p><ul class="who">' + gapsReal.map(function (x, i) { return "<li><span>" + no(i) + "</span><b style=\"font-weight:500\">" + esc(x) + "</b></li>"; }).join("") + "</ul></div>";
    h += chapter(3, "Where you could appear", h3b, h3g, "Matched to what we verified about you. Rules and deadlines are rechecked before anything goes out.", body3, "paper");

    /* ---- 04 Your story ---- */
    var a0 = dirs[0] && !dirs[0].locked ? dirs[0] : null;
    var body4 = "";
    if (a0) {
      var ev = (a0.evidence_ids || []).filter(function (k) { return U[k]; }).slice(0, 4);
      body4 += '<div class="angle ' + ul("") + '"><p class="evhead">Angle 01</p><h3>' + esc(a0.headline) + "</h3><p>" + esc(a0.why) + cites(a0.evidence_ids) + "</p>" +
        (a0.question ? '<div class="ask-q"><b>Answer in your own words</b>' + esc(a0.question) + "</div>" : "") +
        (ev.length ? '<div class="blk" style="margin-top:28px"><p class="evhead">The evidence</p><ul class="evl">' + ev.map(function (k) { var e = U[k], u = PM.safeUrl(e.url); return "<li>" + esc(e.claim) + (u ? '<a rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '">' + esc(PM.host(u)) + " " + PM.arrowOut + "</a>" : "") + "</li>"; }).join("") + "</ul></div>" : "") +
        "</div>";
      body4 += '<div id="pitch-slot">' + (c.pitch && !c.pitch.locked ? pitchHtml(c.pitch, open0) : open0 ? draftCard(open0) : "") + "</div>";
      body4 += '<div class="packrow"><div><p class="blk__t" style="margin:0">Evidence pack<span>&nbsp;Free</span></p><p class="meta" style="margin:4px 0 0">An outline and the questions only you can answer, built from what we verified.</p></div><button class="btn btn--ghost btn--sm" type="button" data-pack' + (c.artifact && !c.artifact.locked ? " data-open" : "") + ">" + (c.artifact && !c.artifact.locked ? "Open the evidence pack" : "Build my evidence pack") + "</button></div>" +
        '<div id="pack-slot"' + (c.artifact && !c.artifact.locked ? " hidden" : "") + ">" + (c.artifact && !c.artifact.locked ? packHtml(c.artifact) : "") + "</div>";
    } else if (dirs.length) {
      body4 += '<div class="angle lock" data-unlock><p class="evhead">Angle 01</p><div class="blurred" aria-hidden="true"><span class="ph ph--title" style="width:84%;height:30px"></span><span class="ph ph--title" style="width:52%;height:30px"></span>' + ph(3, [96, 90, 64]) + "</div></div>" +
        '<div class="letter letter--lk" data-unlock><div class="letter__mast"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" alt="PRmonster"><span class="chip chip--draft"><i></i>Draft</span></div>' +
        '<dl class="letter__to"><dt>To</dt><dd><span class="blurred" style="display:inline-block"><span class="ph" style="width:140px;margin:4px 0"></span></span></dd><dt>Subject</dt><dd><span class="blurred" style="display:block"><span class="ph" style="width:80%;margin:4px 0"></span></span></dd></dl>' +
        '<div class="letter__body"><div class="blurred" aria-hidden="true">' + ph(4, [92, 98, 86, 40]) + '<div style="height:14px"></div>' + ph(3, [96, 88, 60]) + '</div><div class="lockover"><button class="btn" type="button">Save to read your pitch <span class="arr">\u2192</span></button></div></div></div>';
    } else body4 += '<p class="ch__p">Not enough verified evidence for an angle yet. Your firm builds one with you.</p>';
    var moreA = dirs.slice(1).filter(function (x) { return x.locked; }).length;
    if (a0 && moreA) body4 += '<div class="stack" style="margin-top:28px">' + dirs.slice(1).map(function (x, i) { return ghost(i + 1, "Angle", "Headline and the evidence behind it"); }).join("") + "</div>";
    if (free && g.next_move && !g.next_move.locked) body4 += '<p class="today"><b>Do this today</b><span>' + esc(g.next_move.action) + "</span></p>";
    h += chapter(4, "Your story", a0 || dirs.length ? "The story to lead with." : "Your story starts here.", a0 ? "Drawn from your own work, pitched in your voice." : dirs.length ? "Save your report to read it, and the pitch we drafted." : "", "", body4);

    /* ---- 05 Hire your PR firm ---- */
    var POW = [["Press Scan", "Every mention, profile and gap, found in about a minute.", "Done", true], ["Opportunity Radar", "Journalist requests, podcasts, awards, lists and directories matched to you daily.", "Starter"],
      ["Story Engine", "Angles, pitches, bylines and quotes drafted in your voice from your real work.", free ? "1 free" : "Starter"], ["Autonomous Outreach", "Pitches, submissions and follow-ups sent for you. One tap to approve each.", "Pro"],
      ["Placement Proof", "Every feature, quote and backlink verified with the live link. AI-answer citations tracked.", "Starter"], ["Credibility Builder", "Profiles, directories and owned pages brought up to standard.", "Starter"]];
    h += '<section class="hire-ch dark" id="hire"><img class="hire-mon" src="/a/obj-mic-hd.webp" alt="" width="600" height="1067"><div class="rw rw--wide">' +
      '<p class="ch__n rise"><b>05</b>Hire your PR firm</p><h2 class="ch__h rise" style="max-width:20ch">This was one scan.<span class="g"> Your firm runs it every week.</span></h2>' +
      '<p class="ch__p rise">It finds where you belong, writes it in your words, pitches it and proves what lands. You approve everything before it goes out.</p>' +
      '<ul class="powers rise">' + POW.map(function (p, i) { return '<li><span class="pn">' + no(i) + "</span><b>" + esc(p[0]) + "<small" + (p[3] ? ' class="is-done"' : "") + ">" + esc(p[2]) + "</small></b><span>" + esc(p[1]) + "</span></li>"; }).join("") + "</ul>" +
      '<div class="tiers rise"><div class="tierc"><div class="tierc__n">Starter</div><p class="tierc__p">$25<small>/ month</small></p><p>Opportunity Radar, pitches drafted in your voice to approve, profile and directory upgrades, Placement Proof.</p><button class="btn btn--light" type="button" data-pay>Choose Starter</button></div>' +
      '<div class="tierc tierc--pro"><div class="tierc__n">Pro<span class="chip chip--earned"><i></i>The full firm</span></div><p class="tierc__p">$100<small>/ month</small></p><p>Everything in Starter, plus outreach and follow-ups sent for you, expert quotes, backlink campaigns and AI-citation tracking.</p><button class="btn" type="button" data-pay>Choose Pro <span class="arr">\u2192</span></button></div></div>' +
      '<p class="terms">No guaranteed coverage. Nothing goes out without your approval. Cancel anytime.</p>' +
      '<div class="rfoot"><div>' + (c.disclaimers || []).map(function (x) { return '<p class="disc">' + esc(x) + "</p>"; }).join("") + '<p class="disc">Scan research is kept for 30 days, then deleted. \u00a9 2026 PRmonster</p></div><nav><a href="/#scan">New scan</a><a href="/account" id="rf-acc">' + (me ? "Account" : "Sign in") + "</a></nav></div></div></section>";
    h += "</article>";

    var R = $("#reveal"); R.innerHTML = h;
    document.body.classList.add("is-report");
    wire(d);

    function chapter(n, label, ink, grey, para, body, tone) {
      return '<section class="ch' + (tone ? " ch--" + tone : "") + '" id="ch-' + n + '"><div class="rw"><p class="ch__n rise"><b>' + no(n - 1) + "</b>" + esc(label) + '</p><h2 class="ch__h rise">' + esc(ink) + (grey ? '<span class="g"> ' + esc(grey) + "</span>" : "") + "</h2>" +
        (para ? '<p class="ch__p rise">' + esc(para) + "</p>" : "") + '<div class="ch__b rise">' + body + "</div></div></section>";
    }
    function led(n, l, sub, red) { return '<div><dt>' + esc(l) + '</dt><dd class="lv' + (red ? " is-red" : "") + '" data-to="' + (+n || 0) + '">0</dd><dd class="ls">' + esc(sub) + "</dd></div>"; }
    function hostOf(x) { return x.locked ? x.domain : PM.host(x.url); }
    function uniq(a) { var o = []; a.forEach(function (x) { if (x && o.indexOf(x) < 0) o.push(x); }); return o; }
    function rowsHtml(list, cap) {
      return '<ul class="rows">' + list.map(function (x, i) {
        var hide = i >= cap ? " hidden data-more" : "";
        if (x.locked) return '<li class="row lk-row" data-unlock' + hide + '><span class="row__src">' + esc(x.domain || "Source") + '</span><div class="row__txt"><div class="blurred" aria-hidden="true">' + ph(1, [55 + (x.w || 0)]) + '</div></div><span class="row__end">' + chip(x.origin, x.label) + '<span class="lock__icon" style="width:30px;height:30px;box-shadow:none">' + PM.lockIcon + "</span></span></li>";
        return '<li class="row ' + ul("") + '"' + hide + '><span class="row__src">' + esc(PM.host(x.url) || "Source") + (x.source_title ? '<small class="meta">' + esc(String(x.source_title).replace(/[\uD800-\uDFFF\u2600-\u27BF\uFE0F]/g, "").trim().slice(0, 48)) + "</small>" : "") + '</span><span class="row__txt">' + esc(x.claim) + '</span><span class="row__end">' + chip(x.origin, x.label) + srcLink(x.url) + "</span></li>";
      }).join("") + "</ul>" + (list.length > cap ? '<button class="more" type="button" data-more-b>Show all ' + list.length + " <span>\u2193</span></button>" : "");
    }
    function lockline(t, btn) { return '<div class="lockline"><p><span class="lock__icon">' + PM.lockIcon + "</span>" + esc(t) + '</p><button class="btn btn--ink btn--sm" type="button" data-unlock>' + esc(btn || lockBtn) + "</button></div>"; }
    function ghost(i, kind, sub) { return '<div class="ghost" data-unlock><span class="place__no">' + no(i) + '</span><div><span class="chip chip--owned" style="margin-bottom:8px"><i></i>' + esc(kind) + '</span><div class="blurred" aria-hidden="true">' + ph(1, [48 + (i * 13) % 30]) + '</div><span class="meta">' + esc(sub) + '</span></div><span class="lock__icon">' + PM.lockIcon + "</span></div>"; }
    function saveCard() {
      return '<div class="save-c" id="savep"><img src="/a/obj-link-hd.webp" alt="" width="88" height="88"><div><h3>Your report is ready. Save it to open every match.</h3><p>Free. We email you a one-tap link, no password. You come straight back here.</p></div>' +
        '<form id="savep-f" novalidate><div class="field"><input id="savep-em" type="email" autocomplete="email" placeholder="you@yourdomain.com" aria-label="Email address" required><button class="btn">Save my report <span class="arr">\u2192</span></button></div><p class="field-msg" id="savep-m" aria-live="polite"></p></form></div>';
    }
    function placeCard(x) {
      var url = PM.safeUrl(x.url);
      return '<div class="place ' + ul("") + '"><div class="place__top"><span class="place__no">01</span>' + chip("owned", outLabel(x.output_class)) + "</div><h3>" + esc(x.name) + "</h3><p>" + esc(x.fit_reason) + cites(x.evidence_ids) + "</p>" +
        '<dl class="facts">' + (x.missing_proof ? "<dt>Still needed</dt><dd>" + esc(x.missing_proof) + "</dd>" : "") + (x.access ? "<dt>Access</dt><dd>" + esc(x.access) + "</dd>" : "") + "<dt>Status</dt><dd>" + esc(x.note || "Candidate") + "</dd></dl>" +
        '<div class="acts"><button class="btn btn--ink btn--sm" type="button" data-pitch>' + (c.pitch && !c.pitch.locked ? "Read the drafted pitch" : "Draft my pitch") + ' <span class="arr">\u2192</span></button>' + (url ? '<a class="link small" rel="nofollow noopener noreferrer" target="_blank" href="' + esc(url) + '">Their guidelines</a>' : "") + "</div></div>";
    }
  }
  function draftCard(dest) { return '<div class="draft-c"><div><h3>Your pitch to ' + esc(dest.name) + "</h3><p>One short pitch in your voice, grounded only in what we verified. Free.</p></div><button class=\"btn btn--ink btn--sm\" type=\"button\" data-pitch>Draft my pitch <span class=\"arr\">\u2192</span></button></div>"; }
  /* ISO first; tolerate "Tue 2026-11-24 6:53 AM EET (UTC+02:00)" style stamps too. */
  function when(v) { var t = Date.parse(v); if (!isNaN(t)) return t; var m = /(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?.*?UTC([+-]\d{2}):?(\d{2})/.exec(String(v || "")); if (!m) return NaN;
    var hh = +m[2] % 12 + (m[5] === "PM" ? 12 : 0); if (!m[5]) hh = +m[2]; return Date.parse(m[1] + "T" + String(hh).padStart(2, "0") + ":" + m[3] + ":" + (m[4] || "00") + m[6] + ":" + m[7]); }
  function fmtDay(iso) { var t = when(iso); if (isNaN(t)) return "Today"; return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }); }
  function fmtDur(d) { var a = when(d.scan.created_at), b = when(d.scan.completed_at); return !isNaN(a) && !isNaN(b) && b > a && b - a < 3600000 ? fmtClock(b - a) : ""; }
  function logHtml(d) {
    var t0 = when(d.scan.created_at);
    var NAMES = { identity: "Identity", coverage: "Press", work_evidence: "Archive", opportunity: "Radar", comparable: "Benchmark" };
    var items = (d.events || []).filter(function (e) { return e.data && e.data.state && NAMES[e.stage]; }).slice(-5);
    if (!items.length) return '<p class="meta" style="margin:0">Five desks finished this scan.</p>';
    return '<ol class="log">' + items.map(function (e) { var tt = when(e.created_at);
      return "<li><time>" + (!isNaN(t0) && !isNaN(tt) ? fmtClock(tt - t0) : "") + "</time><b><i>" + PM.check + "</i>" + esc(NAMES[e.stage]) + "</b><span>" + esc(humanLine(e.stage, e.message)) + "</span></li>"; }).join("") + "</ol>";
  }

  function pitchHtml(p, dest) {
    var paras = String(p.body || "").split(/\n{2,}|\n/).filter(Boolean).map(function (x) { return "<p>" + esc(x).replace(/\[([^\]]{1,80})\]/g, "<mark>[$1]</mark>") + "</p>"; }).join("");
    return '<div class="letter settle" id="pitch"><div class="letter__mast"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" alt="PRmonster"><span class="chip chip--draft"><i></i>Draft \u00b7 awaiting your approval</span></div>' +
      '<dl class="letter__to"><dt>To</dt><dd>' + esc(dest && dest.name || p.destination || "") + "</dd><dt>Subject</dt><dd>" + esc(p.subject) + "</dd></dl>" +
      '<div class="letter__body">' + paras + "</div>" +
      ((p.cites || []).length ? '<div class="blk" style="margin-top:28px"><p class="evhead">Grounded in</p><ul class="evl">' + p.cites.map(function (e) { var u = PM.safeUrl(e.url); return "<li>" + esc(e.claim) + (u ? '<a rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '">' + esc(PM.host(u)) + " " + PM.arrowOut + "</a>" : "") + "</li>"; }).join("") + "</ul></div>" : "") +
      '<div class="letter__foot"><button class="btn btn--sm" type="button" data-pay data-why="send">Approve and send <span class="arr">\u2192</span></button><button class="btn btn--ghost btn--sm" type="button" id="copy-b">Copy draft</button><button class="btn btn--ghost btn--sm" type="button" data-pitch data-redraft>Redraft</button><span class="meta">Highlighted brackets are yours to fill. ' + esc(p.note || "") + "</span></div></div>";
  }
  function packHtml(A) {
    return '<div class="pack settle" id="pack"><p class="evhead">Evidence pack \u00b7 free</p><h4>' + esc(A.title) + '</h4><p class="small" style="margin:0;color:var(--body)">' + esc(A.angle) + '</p><div class="cols2">' +
      '<div><p class="evhead">What you can already show</p><ul class="evl">' + (A.can_show || []).map(function (x) { var u = PM.safeUrl(x.url); return "<li>" + esc(x.claim) + (u ? '<a rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '">' + esc(PM.host(u)) + " " + PM.arrowOut + "</a>" : "") + "</li>"; }).join("") + "</ul>" +
      '<p class="evhead" style="margin-top:20px">Answer in your own words</p><ol>' + (A.questions || []).map(function (q) { return "<li><span>" + esc(q) + "</span></li>"; }).join("") + "</ol></div>" +
      '<div><p class="evhead">Outline</p><ol>' + (A.outline || []).map(function (o) { return "<li><span><b>" + esc(o.heading) + "</b>" + (o.needs_input ? ' <span class="chip chip--draft" style="height:20px;font-size:11px">needs your input</span>' : "") + "<br>" + esc(o.contents) + "</span></li>"; }).join("") + "</ol></div></div>" +
      '<p class="meta" style="margin:16px 0 0">' + esc(A.note || "") + "</p></div>";
  }

  function wire(d) {
    var free = d.access !== "anon";
    $$(".ledger .lv").forEach(function (n, i) { setTimeout(function () { PM.count(n, n.getAttribute("data-to")); }, PM.reduce ? 0 : 250 + i * 120); });
    PM.rise($("#reveal"));
    $$("[data-more-b]").forEach(function (b) { b.addEventListener("click", function () { $$("[data-more]", b.previousElementSibling).forEach(function (r) { r.hidden = false; }); b.remove(); }); });
    var j = $(".jump"); if (j) j.addEventListener("click", function (e) { e.preventDefault(); $("#ch-1").scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "start" }); });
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
    wirePitch(d);
    if (!free) { wireSaveForm("#savep-f", "#savep-em", "#savep-m"); watchSave(); } else hideSave();
  }
  function wirePitch(d) {
    $$("[data-pitch]").forEach(function (tb) { tb.onclick = function () {
      var p = d.brief.content.pitch;
      if (p && !p.locked && !tb.hasAttribute("data-redraft")) { var el = $("#pitch"); if (el) el.scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "start" }); return; }
      var t2 = $("#pitch-slot [data-pitch]") || tb;
      if (t2 !== tb) $("#pitch-slot").scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "center" });
      busy(t2, "Drafting in your voice");
      api("/pitch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ index: 0 }) }).then(function (r) { return r.json().then(function (j) { return { r: r, j: j }; }); })
        .then(function (x) { if (x.r.ok && x.j.pitch) { d.brief.content.pitch = x.j.pitch; $("#pitch-slot").innerHTML = pitchHtml(x.j.pitch, (d.brief.content.strategy.destinations || [])[0]);
            $$(".place [data-pitch]").forEach(function (b) { b.innerHTML = 'Read the drafted pitch <span class="arr">\u2192</span>'; }); wirePitch(d); $("#pitch").scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "start" }); }
          else { done(t2, t2.hasAttribute("data-redraft") ? "Redraft" : "Draft my pitch"); PM.toast(x.r.status === 429 ? "One moment. Try again in a minute." : x.r.status === 402 ? "More pitches open when you hire your firm." : "We could not draft it just now. Try again."); } })
        .catch(function () { done(t2, "Draft my pitch"); PM.toast("Network hiccup. Try again."); }); }; });
    $$("#pitch-slot [data-pay]").forEach(function (b) { b.onclick = function () { openPay("send"); }; });
    var cb = $("#copy-b"); if (cb) cb.onclick = function () { var p = $("#pitch"); var dd = $$(".letter__to dd", p); var txt = "Subject: " + (dd[1] ? dd[1].textContent : "") + "\n\n" + $$(".letter__body p", p).map(function (x) { return x.textContent; }).join("\n\n");
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { PM.toast("Draft copied."); }, function () { PM.toast("Select the text to copy it."); }); };
  }
  function busy(b, label) { b.disabled = true; b._h = b.innerHTML; b.innerHTML = '<span class="spinner' + (/ghost/.test(b.className) ? " spinner--ink" : "") + '"></span>' + esc(label) + "\u2026"; }
  function done(b, label) { b.disabled = false; b.innerHTML = esc(label) + (/btn--ink/.test(b.className) ? ' <span class="arr">\u2192</span>' : ""); }

  /* The floating save sheet appears only while the inline save card is out of view (signed-out visitors). */
  function watchSave() {
    var card = $("#savep"); if (!card || !("IntersectionObserver" in window)) return;
    var seen = false, past = false;
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { seen = e.isIntersecting; }); sync(); }, { threshold: 0.15 });
    io.observe(card);
    function sync() { if (card.classList.contains("is-sent")) { hideSave(); return; } if (!seen && past) showSave(); else hideSave(); }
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
          if (r.ok) { $$("#save-in, #savep").forEach(function (box) { box.classList.add("is-sent");
            box.innerHTML = box.id === "savep" ? '<img class="settle" src="/a/obj-verified-hd.webp" alt=""><div class="settle"><h3>Check your inbox.</h3><p>We sent a one-tap link to ' + esc(em) + ". It brings you right back here, with everything open.</p></div>"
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
