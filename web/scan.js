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
        var o = $('.obj[data-for="' + k + '"]'); if (o) o.classList.toggle("is-lit", st[k].state === "done");
      }
      var line = li.querySelector(".desk__line");
      if (st[k].line && line.getAttribute("data-l") !== st[k].line) { line.setAttribute("data-l", st[k].line); line.textContent = humanLine(k, st[k].line); line.classList.remove("settle"); void line.offsetWidth; line.classList.add("settle"); }
    });
    $("#th-stage").textContent = d.scan.state === "awaiting_information" ? "Waiting for your link" : (STAGE_LINE[lastStage] || "Working");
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
    var ask = $("#ask"); ask.hidden = d.scan.state !== "awaiting_information";
    if (d.scan.state === "awaiting_information") $("#th-lede").textContent = "We paused to make sure we research the right person.";
  }
  function humanLine(k, s) {
    var m;
    if (k === "coverage" && (m = /^(\d+) pages mention the subject \(of (\d+) checked\)/.exec(s))) return m[1] + " of " + m[2] + " pages checked mention you";
    if (k === "work_evidence" && (m = /^(\d+) owned pages read/.exec(s))) return m[1] + " of your pages read";
    if (k === "opportunity" && (m = /^(\d+) candidate routes/.exec(s))) return m[1] + " openings to verify";
    return s.length > 80 ? s.slice(0, 78) + "…" : s;
  }

  $("#ask-f").addEventListener("submit", function (e) {
    e.preventDefault(); var v = $("#ask-in").value.trim(), m = $("#ask-m");
    if (!/^https?:\/\/\S+\.\S+/.test(v)) { m.textContent = "Use a full link, starting with https://"; m.className = "field-msg is-err"; return; }
    m.className = "field-msg"; m.textContent = "Continuing with that link…";
    api("/identity", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: v }) })
      .then(function (r) { m.textContent = r.ok ? "Thanks. The desks are back at work." : "That did not work. Check the link and send it again."; });
  });

  /* ---------------- Reveal ---------------- */
  var ORIGIN = { earned_reported: ["Earned", "#E8201B"], earned_contributed: ["Earned, contributed", "#F2746F"], syndicated: ["Syndicated", "#B8B2A7"], paid: ["Paid", "#E0A33A"],
    owned: ["Owned", "#111111"], profile: ["Owned profile", "#5A5A5A"], directory: ["Directory", "#9A958C"], partner: ["Partner", "#C9C4BB"], unknown: ["Unlabelled", "#DDD8CF"] };
  function chip(origin, label) {
    var cls = /^earned/.test(origin) ? "chip--earned" : origin === "paid" ? "chip--paid" : "chip--owned";
    return '<span class="chip ' + cls + '"><i></i>' + esc(label || (ORIGIN[origin] || ORIGIN.unknown)[0]) + "</span>";
  }
  var OUT = { earned: "Earned feature", contributed: "Contributed article", owned: "Owned channel", directory: "Directory listing", award: "Award", podcast: "Podcast", list: "List", paid: "Paid placement", partner: "Partner", review: "Review platform" };
  function outLabel(c) { return OUT[c] || (c ? String(c).replace(/_/g, " ").replace(/^./, function (x) { return x.toUpperCase(); }) : "Destination"); }
  function ph(n, w) { var s = ""; for (var i = 0; i < n; i++) s += '<span class="ph" style="width:' + (w && w[i] || (60 + ((i * 37) % 38))) + '%"></span>'; return s; }
  function lockBadge(title, sub) { return '<div class="lock__badge"><div class="lock__txt">' + esc(title) + "<span>" + esc(sub) + '</span></div><span class="lock__icon">' + PM.lockIcon + "</span></div>"; }
  function ul(cls) { return justUnlocked ? cls + " unlock-in" : cls; }

  function render(d) {
    var c = d.brief.content, s = c.sections || {}, g = c.strategy || {}, free = d.access !== "anon";
    var dirs = g.directions || [], dests = g.destinations || [];
    var all = [].concat(s.identity || [], s.coverage || [], s.presence || [], s.work || []);
    var U = {}; all.concat(s.route_evidence || [], s.comparables || []).forEach(function (x) { if (x && x.evidence_id && x.url) U[x.evidence_id] = x; });
    function cites(ids) { return (ids || []).filter(function (i) { return U[i] && PM.safeUrl(U[i].url); }).slice(0, 4).map(function (i, n) { return '<a class="cite" rel="nofollow noopener noreferrer" target="_blank" href="' + esc(PM.safeUrl(U[i].url)) + '" title="' + esc(U[i].claim) + '">' + (n + 1) + "</a>"; }).join(""); }
    var subj = c.subject || d.scan.input_raw;
    var who = (s.identity || []).filter(function (x) { return x.claim; }).slice(0, 2).map(function (x) { return x.claim.replace(/^Works on:\s*/i, "Works on "); });
    var coverage = s.coverage || [], presence = s.presence || [], work = s.work || [];
    var mix = {}; [].concat(coverage, presence, work).forEach(function (x) { var o = x.origin || "unknown"; mix[o] = (mix[o] || 0) + 1; });
    var mixTotal = Object.keys(mix).reduce(function (a, k) { return a + mix[k]; }, 0);
    var outlets = (d.live && d.live.outlets) || [];
    var h = "";

    /* Hero + credibility snapshot (free-visible: real counts and labels only) */
    h += '<section class="bh wrap"><div class="bh__grid"><div class="rise">' +
      '<p class="eyebrow"><span class="dot"></span>Your brief · ' + (d.scan.state === "succeeded" ? "ready" : "ready, partial") + "</p>" +
      '<h1 class="display">' + esc(subj) + ', <em>on the record</em><span class="k">.</span></h1>' +
      (who.length ? '<p class="lede">' + esc(who.join(". ")) + (/[.!?]$/.test(who[who.length - 1]) ? "" : ".") + "</p>" : '<p class="lede">Here is what the public record shows, and where your work belongs next.</p>') +
      '</div><div class="bh__art" aria-hidden="true"><div class="obj a1"><div class="obj__sh"></div><img src="/a/obj-newspaper-hd.webp" alt=""></div><div class="obj a2"><div class="obj__sh"></div><img src="/a/obj-verified-hd.webp" alt=""></div><div class="obj a3"><div class="obj__sh"></div><img src="/a/obj-link-hd.webp" alt=""></div></div></div>' +
      '<div class="card snap rise"><div class="snap__top"><h2 class="h3">Credibility snapshot</h2><span class="meta">Only what we verified, with sources</span></div>' +
      '<div class="snap__stats">' +
      stat(coverage.length, "Earned mentions") + stat(presence.length, "Profiles you own") + stat(work.length, "Pages of your work") + stat(dirs.length, "Story angles") + stat(dests.length, "Destinations matched") +
      "</div>";
    if (mixTotal) {
      h += '<div class="mix"><div class="mix__bar" role="img" aria-label="Mix of what we found">' + Object.keys(ORIGIN).filter(function (k) { return mix[k]; }).map(function (k) { return '<span style="flex:' + mix[k] + ";background:" + ORIGIN[k][1] + '"></span>'; }).join("") + "</div>" +
        '<ul class="mix__legend">' + Object.keys(ORIGIN).filter(function (k) { return mix[k]; }).map(function (k) { return '<li><i style="background:' + ORIGIN[k][1] + '"></i>' + esc(ORIGIN[k][0]) + " · " + mix[k] + "</li>"; }).join("") + "</ul></div>";
    }
    if (outlets.length) h += '<div class="snap__seen"><p class="seen__l">Seen on</p>' + outlets.slice(0, 10).map(function (o) { return '<span class="chip">' + esc(o) + "</span>"; }).join("") + "</div>";
    h += "</div></section>";

    /* Where you belong (Opportunity Radar) */
    if (dests.length) {
      h += '<section class="sec wrap" id="belong"><div class="sec__head rise"><div><p class="eyebrow">Opportunity Radar</p><h2 class="h2">Where you <em>belong</em><span class="k">.</span></h2></div>' +
        "<p>Matched to your verified work. Rules and deadlines are rechecked before anything goes out.</p></div><div class=\"destfull\">";
      var lockedD = "";
      dests.forEach(function (x, i) {
        if (x.locked) {
          lockedD +=
          '<article class="card dcard lock is-locked rise" data-unlock tabindex="0" role="button" aria-label="Locked destination. Unlock to see it."><div class="dcard__top"><span class="dcard__n">' + String(i + 1).padStart(2, "0") + "</span>" + chip("owned", outLabel(x.output_class)) + '</div><div class="blurred" aria-hidden="true"><span class="ph ph--title" style="width:72%"></span>' + ph(4) + "</div>" +
            lockBadge(free ? "Unlock with your firm" : "Save your brief to unlock", free ? "Name, fit and a drafted pitch" : "Name, fit and why it suits you") + "</article>";
        } else {
          var url = PM.safeUrl(x.url);
          h += '<article class="card dcard is-full ' + ul("rise") + '" id="dest-0"><div class="dcard__top"><span class="dcard__n">' + String(i + 1).padStart(2, "0") + "</span>" + chip("owned", outLabel(x.output_class)) + "</div>" +
            "<div class=\"dcard__cols\"><div><h3>" + esc(x.name) + "</h3><p style=\"margin-top:14px\">" + esc(x.fit_reason) + cites(x.evidence_ids) + "</p></div><div class=\"dcard__side\">" +
            '<dl class="kv"><dt>Still needed</dt><dd>' + esc(x.missing_proof) + "</dd>" + (x.access ? "<dt>Access</dt><dd>" + esc(x.access) + "</dd>" : "") + "</dl>" +
            '<div class="dcard__act"><button class="btn btn--ink btn--sm" type="button" id="pitch-b">' + (c.pitch && !c.pitch.locked ? "Redraft the pitch" : "Draft my pitch") + ' <span class="arr">→</span></button>' +
            (url ? '<a class="link small" rel="nofollow noopener noreferrer" target="_blank" href="' + esc(url) + '">Their guidelines</a>' : "") + "</div></div></div></article>";
        }
      });
      h += '</div>' + (lockedD ? '<div class="lockgrid">' + lockedD + "</div>" : "") + '<div id="pitch-slot">' + (c.pitch && !c.pitch.locked ? pitchHtml(c.pitch, dests[0]) : "") + "</div></section>";
    }

    /* Story angles (Story Engine) */
    if (dirs.length) {
      h += '<section class="sec wrap" id="angles"><div class="sec__head rise"><div><p class="eyebrow">Story Engine</p><h2 class="h2">Your story <em>angles</em><span class="k">.</span></h2></div>' +
        "<p>Drawn only from your own work and coverage. Every line links to its source.</p></div>";
      var first = dirs[0];
      if (!first.locked) {
        h += '<article class="card angle ' + ul("rise") + '"><div><p class="eyebrow" style="margin-bottom:0">Angle 01</p><h3>' + esc(first.headline) + "</h3><p>" + esc(first.why) + cites(first.evidence_ids) + "</p>" +
          '<div class="angle__q"><b>In your own words</b>' + esc(first.question) + "</div></div>" +
          '<div class="angle__side"><div><p class="evhead">The evidence</p><ul class="evlist">' + (first.evidence_ids || []).filter(function (i) { return U[i]; }).slice(0, 4).map(function (i) { var e = U[i]; return "<li>" + esc(e.claim) + (PM.safeUrl(e.url) ? '<a rel="nofollow noopener noreferrer" target="_blank" href="' + esc(PM.safeUrl(e.url)) + '">' + esc(PM.host(e.url)) + " " + PM.arrowOut + "</a>" : "") + "</li>"; }).join("") + "</ul></div>" +
          '<button class="btn btn--ghost" type="button" id="pack-b">' + (c.artifact && !c.artifact.locked ? "Rebuild the evidence pack" : "Build my evidence pack") + "</button></div></article>" +
          '<div id="pack-slot">' + (c.artifact && !c.artifact.locked ? packHtml(c.artifact) : "") + "</div>";
      }
      var rest = dirs.filter(function (x) { return x.locked; });
      if (rest.length) {
        h += '<div class="angles-more">' + rest.map(function (x, j) {
          return '<article class="card acard lock is-locked rise" data-unlock tabindex="0" role="button" aria-label="Locked story angle"><p class="dcard__n">Angle ' + String(dirs.length - rest.length + j + 1).padStart(2, "0") + '</p><div class="blurred" aria-hidden="true"><span class="ph ph--title" style="width:84%"></span><span class="ph ph--title" style="width:52%"></span>' + ph(2) + "</div>" +
            lockBadge(free ? "Unlock every angle" : "Save your brief to unlock", free ? "Headline, evidence and pitch" : "Headline and the evidence behind it") + "</article>";
        }).join("") + "</div>";
      }
      h += "</section>";
    }

    /* Mention map (Press Scan) */
    h += '<section class="sec wrap" id="map"><div class="sec__head rise"><div><p class="eyebrow">Press Scan</p><h2 class="h2">Your mention <em>map</em><span class="k">.</span></h2></div>' +
      "<p>Every mention and profile we verified, labelled earned, owned or paid.</p></div>";
    var ctaDone = false;
    h += mgroup("Coverage", coverage, "No earned coverage verified in this pass. That is exactly what your firm goes after.") +
         mgroup("Your channels", presence, "No owned profiles verified yet.") + mgroup("Your work", work, "");
    h += "</section>";

    /* Credibility gaps (Credibility Builder) */
    var gaps = c.gaps || [];
    if (gaps.length || g.next_move) {
      h += '<section class="sec wrap" id="gaps"><div class="sec__head rise"><div><p class="eyebrow">Credibility Builder</p><h2 class="h2">What is holding you <em>back</em><span class="k">.</span></h2></div>' +
        "<p>The gaps between you and the places you belong.</p></div>";
      if (gaps.length) {
        h += '<ol class="gaps">' + gaps.map(function (x) {
          return typeof x === "string" ? '<li class="card ' + ul("rise") + '"><p>' + esc(x) + "</p></li>"
            : '<li class="card lock is-locked rise" data-unlock tabindex="0" role="button" aria-label="Locked gap"><div><div class="blurred" aria-hidden="true">' + ph(2, [88, 54]) + '</div><p class="meta" style="margin-top:8px;display:flex;align-items:center;gap:8px"><span class="lock__icon" style="width:24px;height:24px">' + PM.lockIcon + "</span>" + (free ? "Unlock with your firm" : "Save your brief to unlock") + "</p></div></li>";
        }).join("") + "</ol>";
      }
      if (g.next_move && !g.next_move.locked) h += '<div class="card move ' + ul("rise") + '"><div><p class="eyebrow" style="margin-bottom:0">Your free next move</p><h3>' + esc(g.next_move.action) + '</h3><p class="small" style="margin:0">' + esc(g.next_move.why) + '</p></div><button class="btn btn--ghost" type="button" data-pay>Have your firm do it</button></div>';
      h += "</section>";
    }

    /* Retainer: the superpowers */
    h += '<section class="ret"><div class="wrap" style="position:relative"><img class="ret__mon" src="/a/prmonster-monster-512.webp" alt="" aria-hidden="true">' +
      '<div class="ret__head rise"><div><p class="eyebrow">Your firm, on retainer</p><h2 class="h2">This was one scan. <em>Imagine it every week</em><span class="k">.</span></h2></div>' +
      "<p>Six desks working for you, around the clock. You approve every word before it goes out.</p></div><div class=\"powers\">" +
      power(1, "Press Scan", "Every mention, profile and gap, found in about a minute.", "Ran just now", true) +
      power(2, "Opportunity Radar", "Journalist requests, podcasts, awards, lists and directories matched to you daily.", "Starter") +
      power(3, "Story Engine", "Angles, pitches, bylines and quotes drafted in your voice.", free ? "1 angle unlocked · Starter for all" : "Starter") +
      power(4, "Autonomous Outreach", "Pitches, submissions and follow-ups sent for you. One tap to approve.", "Pro") +
      power(5, "Placement Proof", "Every feature, quote and backlink verified with the live link.", "Starter") +
      power(6, "Credibility Builder", "Profiles, directories and your own pages brought up to standard.", "Starter") +
      '</div><div class="ret__cta"><button class="btn" type="button" data-pay>Hire your PR firm <span class="arr">→</span></button><span class="meta">From $25 a month. No guaranteed coverage. Nothing goes out without your approval.</span></div></div></section>';
    h += '<div class="wrap"><p class="disc">' + (c.disclaimers || []).map(esc).join(" ") + "</p></div>";

    var R = $("#reveal"); R.innerHTML = h; PM.rise(R);
    wire(d);
    function stat(n, l) { return '<div class="stat"><span class="num" data-to="' + (+n || 0) + '">0</span><p>' + esc(l) + "</p></div>"; }
    function power(n, name, line, tag, live) { return '<div class="power"><span class="power__n">' + String(n).padStart(2, "0") + "</span><h3>" + esc(name) + "</h3><p>" + esc(line) + '</p><span class="chip' + (live ? " chip--live" : "") + '">' + esc(tag) + "</span></div>"; }
    function mgroup(title, arr, empty) {
      if (!arr.length && !empty) return "";
      var out = '<div class="mgroup rise"><h3>' + esc(title) + '</h3><span class="meta">' + arr.length + " verified</span></div>";
      if (!arr.length) return out + '<p class="small">' + esc(empty) + "</p>";
      var locked = arr[0] && arr[0].locked;
      out += '<ul class="mrows' + (locked ? " mlocked" : "") + '">' + arr.slice(0, locked ? 4 : 40).map(function (x) {
        if (x.locked) return '<li class="mrow"><span class="mrow__src">' + esc(x.domain || "Source") + '</span><div class="mrow__claim blurred" aria-hidden="true">' + ph(1, [70 + (x.w || 0) % 25]) + "</div>" + chip(x.origin, x.label) + "</li>";
        var url = PM.safeUrl(x.url);
        return '<li class="mrow ' + ul("") + '"><span class="mrow__src">' + esc(PM.host(x.url) || x.source_title || "Source") + '</span><span class="mrow__claim">' + esc(x.claim) + "</span>" +
          '<span style="display:inline-flex;gap:10px;align-items:center">' + chip(x.origin, x.label) + (url ? '<a class="go" rel="nofollow noopener noreferrer" target="_blank" href="' + esc(url) + '" aria-label="Open source">' + PM.arrowOut + "</a>" : "") + "</span></li>";
      }).join("") + (locked && !ctaDone ? (ctaDone = true, '<div class="mlocked__cta"><button class="btn btn--ink btn--sm" type="button" data-unlock>Save your brief to read every line</button></div>') : "") + "</ul>";
      return out;
    }
  }

  function pitchHtml(p, dest) {
    var paras = String(p.body || "").split(/\n{2,}|\n/).filter(Boolean).map(function (x) { return "<p>" + esc(x).replace(/\[([^\]]{1,80})\]/g, "<mark>[$1]</mark>") + "</p>"; }).join("");
    return '<article class="card pitch settle" id="pitch"><div class="pitch__head"><span class="h3" style="font-size:15px">Drafted pitch · ' + esc(dest && dest.name || p.destination || "") + '</span><span class="chip chip--draft"><i></i>Draft · awaiting your approval</span></div>' +
      '<div class="pitch__body"><p class="pitch__subj"><span>Subject</span>' + esc(p.subject) + '</p><div class="pitch__text">' + paras + "</div>" +
      ((p.cites || []).length ? '<p class="evhead" style="margin-top:28px">Grounded in</p><ul class="evlist">' + p.cites.map(function (e) { var u = PM.safeUrl(e.url); return "<li>" + esc(e.claim) + (u ? '<a rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '">' + esc(PM.host(u)) + " " + PM.arrowOut + "</a>" : "") + "</li>"; }).join("") + "</ul>" : "") +
      '</div><div class="pitch__foot"><button class="btn" type="button" data-pay data-why="send">Approve and send <span class="arr">→</span></button><button class="btn btn--ghost btn--sm" type="button" id="copy-b">Copy draft</button><span class="meta">Highlighted brackets are yours to fill. ' + esc(p.note || "") + "</span></div></article>";
  }
  function packHtml(A) {
    return '<article class="card pack settle" id="pack"><p class="eyebrow" style="margin-bottom:12px">Your free evidence pack</p><h3 class="h2" style="font-size:clamp(28px,3vw,40px)">' + esc(A.title) + '</h3><p class="lede" style="margin-top:14px">' + esc(A.angle) + "</p>" +
      "<h4>What you can already show</h4><ul class=\"evlist\">" + (A.can_show || []).map(function (x) { var u = PM.safeUrl(x.url); return "<li>" + esc(x.claim) + (u ? '<a rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '">' + esc(PM.host(u)) + " " + PM.arrowOut + "</a>" : "") + "</li>"; }).join("") + "</ul>" +
      "<h4>Outline</h4><ol>" + (A.outline || []).map(function (o) { return "<li><b>" + esc(o.heading) + "</b>" + (o.needs_input ? ' <span class="chip chip--paid" style="height:22px">needs your input</span>' : "") + "<br>" + esc(o.contents) + "</li>"; }).join("") + "</ol>" +
      "<h4>Answer in your own words</h4><ol>" + (A.questions || []).map(function (q) { return "<li>" + esc(q) + "</li>"; }).join("") + "</ol>" +
      '<p class="meta" style="margin-top:20px">' + esc(A.note || "") + "</p></article>";
  }

  function wire(d) {
    var free = d.access !== "anon";
    $$(".stat .num").forEach(function (n, i) { setTimeout(function () { PM.count(n, n.getAttribute("data-to")); }, PM.reduce ? 0 : 250 + i * 90); });
    $$("[data-unlock]").forEach(function (el) {
      var go = function () { free ? openPay() : nudgeSave(); };
      el.addEventListener("click", go);
      el.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
    $$("#reveal [data-pay]").forEach(function (b) { b.addEventListener("click", function () { openPay(b.getAttribute("data-why")); }); });
    var pb = $("#pack-b"); if (pb) pb.addEventListener("click", function () { busy(pb, "Building your evidence pack");
      api("/direction", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ index: 0 }) }).then(function (r) { return r.json().then(function (j) { return { r: r, j: j }; }); })
        .then(function (x) { if (x.r.ok && x.j.artifact) { $("#pack-slot").innerHTML = packHtml(x.j.artifact); done(pb, "Rebuild the evidence pack"); $("#pack").scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "start" }); }
          else { done(pb, "Build my evidence pack"); PM.toast(x.r.status === 429 ? "One moment. Try again in a minute." : x.r.status === 403 ? "Save your brief first." : "We could not build it just now. Try again."); } })
        .catch(function () { done(pb, "Build my evidence pack"); PM.toast("Network hiccup. Try again."); }); });
    var tb = $("#pitch-b"); if (tb) tb.addEventListener("click", function () { busy(tb, "Drafting in your voice");
      api("/pitch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ index: 0 }) }).then(function (r) { return r.json().then(function (j) { return { r: r, j: j }; }); })
        .then(function (x) { if (x.r.ok && x.j.pitch) { $("#pitch-slot").innerHTML = pitchHtml(x.j.pitch, (d.brief.content.strategy.destinations || [])[0]); wirePitch(); done(tb, "Redraft the pitch"); $("#pitch").scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "start" }); }
          else { done(tb, "Draft my pitch"); PM.toast(x.r.status === 429 ? "One moment. Try again in a minute." : "We could not draft it just now. Try again."); } })
        .catch(function () { done(tb, "Draft my pitch"); PM.toast("Network hiccup. Try again."); }); });
    wirePitch();
    var fab = $("#fab"); fab.hidden = !free;
    if (free) { var snap = $(".snap"); var on = function () { fab.classList.toggle("is-on", snap && snap.getBoundingClientRect().bottom < 0 && !document.getElementById("pay").classList.contains("is-open")); }; window.addEventListener("scroll", on, { passive: true }); on(); }
    if (!free) showSave(); else hideSave();
  }
  function wirePitch() {
    $$("#pitch-slot [data-pay]").forEach(function (b) { b.onclick = function () { openPay("send"); }; });
    var cb = $("#copy-b"); if (cb) cb.onclick = function () { var p = $("#pitch"); var txt = $(".pitch__subj", p).textContent.replace(/^Subject/, "Subject: ") + "\n\n" + $$(".pitch__text p", p).map(function (x) { return x.textContent; }).join("\n\n");
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { PM.toast("Draft copied."); }, function () { PM.toast("Select the text to copy it."); }); };
  }
  function busy(b, label) { b.disabled = true; b._h = b.innerHTML; b.innerHTML = '<span class="spinner' + (b.classList.contains("btn--ghost") ? " spinner--ink" : "") + '"></span>' + esc(label) + "…"; }
  function done(b, label) { b.disabled = false; b.innerHTML = esc(label) + (b.classList.contains("btn--ink") ? ' <span class="arr">→</span>' : ""); }

  /* ---------------- Save sheet (anonymous) ---------------- */
  function showSave() { var s = $("#save"); s.hidden = false; document.body.classList.add("has-sheet"); requestAnimationFrame(function () { requestAnimationFrame(function () { s.classList.add("is-open"); }); }); }
  function hideSave() { var s = $("#save"); s.classList.remove("is-open"); document.body.classList.remove("has-sheet"); setTimeout(function () { s.hidden = true; }, 600); }
  function nudgeSave() { var s = $("#save"); s.classList.remove("pulse"); void s.offsetWidth; if (!PM.reduce) s.classList.add("pulse"); $("#save-em") && $("#save-em").focus({ preventScroll: true }); }
  $("#save-f").addEventListener("submit", function (e) {
    e.preventDefault(); var em = $("#save-em").value.trim(), m = $("#save-m"), b = $("#save-b");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) { m.className = "field-msg is-err"; m.textContent = "That email does not look right."; return; }
    localStorage.setItem("pm_claim", JSON.stringify({ id: id, t: t }));
    b.disabled = true; b.innerHTML = '<span class="spinner"></span>Sending';
    fetch("/api/auth/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: em }) })
      .then(function (r) {
        if (r.ok) {
          var box = $("#save-in"); box.classList.add("is-sent");
          box.innerHTML = '<div class="save__mon"><img src="/a/obj-verified-hd.webp" alt=""></div><div class="settle"><h2>Check your inbox.</h2><p>We sent a one-tap link to ' + esc(em) + ". It brings you right back here, unlocked.</p></div>";
        } else { b.disabled = false; b.innerHTML = 'Unlock <span class="arr">→</span>'; m.className = "field-msg is-err"; m.textContent = r.status === 429 ? "Too many emails right now. Try again in a few minutes." : "We could not send the email. Try again."; }
      }).catch(function () { b.disabled = false; b.innerHTML = 'Unlock <span class="arr">→</span>'; m.className = "field-msg is-err"; m.textContent = "Network hiccup. Try again."; });
  });

  /* ---------------- Paywall (shared, in ui.js) ---------------- */
  function openPay(why) { $("#fab").classList.remove("is-on"); PM.openPay(why); }

  /* ---------------- Flow ---------------- */
  function showError(kind) {
    clearInterval(clockT);
    $("#main").innerHTML = '<section class="wrap err"><p class="eyebrow"><span class="dot"></span>Press Scan</p><h1 class="display" style="font-size:clamp(44px,6vw,84px)">' +
      (kind === "link" ? "This link has <em>expired</em>" : "This scan <em>stopped early</em>") + '<span class="k">.</span></h1><p class="lede">' +
      (kind === "link" ? "Scan links are private and last 30 days. Run a fresh scan, it takes about a minute." : "Nothing was charged and nothing was sent. A fresh scan usually fixes it.") +
      '</p><a class="btn" href="/#scan">Run a fresh scan <span class="arr">→</span></a></section>';
  }
  function reveal(d) {
    if (["failed", "cancelled", "expired"].indexOf(d.scan.state) >= 0 && !d.brief) { showError("scan"); return; }
    revealed = true; clearInterval(clockT);
    var swap = function () { render(d); $("#theatre").hidden = true; $("#reveal").hidden = false; window.scrollTo(0, 0); };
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
  fetch("/api/me").then(function (r) { return r.ok ? r.json() : null; }, function () { return null; }).then(function (u) { me = u; PM.initPay({ scanId: id, me: u }); if (!u) $("#nav-acc").textContent = "Sign in"; }).then(step);
})();
