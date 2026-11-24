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

  /* ---------------- Reveal: the application workspace ---------------- */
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
  var I = {
    overview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    mentions: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h13a3 3 0 0 1 3 3v11H7a3 3 0 0 1-3-3z"/><path d="M8 9h8M8 13h8M8 17h4"/></svg>',
    opps: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>',
    angles: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1 11-11a2.1 2.1 0 0 0-3-3L5 16z"/><path d="M14 6l3 3"/></svg>',
    cred: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
    route: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h6a4 4 0 0 0 0-8h-4a4 4 0 0 1 0-8h6"/></svg>'
  };
  var VIEWS = [["overview", "Overview"], ["mentions", "Mentions"], ["opps", "Opportunities"], ["angles", "Angles & Pitches"], ["cred", "Credibility"], ["route", "Route"]];
  var current = "overview";

  function render(d) {
    var c = d.brief.content, s = c.sections || {}, g = c.strategy || {}, free = d.access !== "anon";
    var dirs = g.directions || [], dests = g.destinations || [];
    var coverage = s.coverage || [], presence = s.presence || [], work = s.work || [];
    var all = [].concat(s.identity || [], coverage, presence, work);
    var U = {}; all.concat(s.route_evidence || [], s.comparables || []).forEach(function (x) { if (x && x.evidence_id && x.url) U[x.evidence_id] = x; });
    function cites(ids) { return (ids || []).filter(function (i) { return U[i] && PM.safeUrl(U[i].url); }).slice(0, 4).map(function (i, n) { return '<a class="cite" rel="nofollow noopener noreferrer" target="_blank" href="' + esc(PM.safeUrl(U[i].url)) + '" title="' + esc(U[i].claim) + '">' + (n + 1) + "</a>"; }).join(""); }
    function srcLink(u) { u = PM.safeUrl(u); return u ? '<a class="go" rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '" aria-label="Open source">' + PM.arrowOut + "</a>" : ""; }
    var subj = c.subject || d.scan.input_raw;
    var who = (s.identity || []).filter(function (x) { return x.claim; }).slice(0, 2).map(function (x) { return x.claim.replace(/^Works on:\s*/i, "Works on "); });
    var mix = {}; [].concat(coverage, presence, work).forEach(function (x) { var o = x.origin || "unknown"; mix[o] = (mix[o] || 0) + 1; });
    var outlets = (d.live && d.live.outlets) || [];
    var gaps = c.gaps || [];
    var lockT = free ? "Unlock with your firm" : "Save your brief to unlock";
    var counts = { mentions: coverage.length + presence.length + work.length, opps: dests.length, angles: dirs.length, cred: gaps.length };
    var partial = d.scan.state !== "succeeded";

    /* App bar context */
    $("#ab-ctx").innerHTML = '<span class="ab__subj">' + esc(subj) + '</span><span class="pill' + (partial ? " pill--warn" : "") + '"><i></i>' + (partial ? "Ready, partial" : "Ready") + '</span><span class="pill pill--muted">' + (free ? "Free brief" : "Preview") + "</span>";

    var h = '<div class="app"><nav class="rail" role="tablist" aria-label="Brief sections"><p class="rail__lbl">Brief</p>' +
      VIEWS.map(function (v) {
        var n = counts[v[0]]; var locked = v[0] === "route";
        return '<button class="tab" role="tab" type="button" data-v="' + v[0] + '" aria-selected="' + (v[0] === current) + '">' + I[v[0]] + "<span>" + v[1] + "</span>" +
          (locked ? '<span class="lk">' + PM.lockIcon + "</span>" : n != null ? '<span class="cnt">' + n + "</span>" : "") + "</button>";
      }).join("") +
      '<p class="rail__foot">Scanned ' + esc(fmtWhen(d.scan.created_at)) + ". Research is kept 30 days.</p></nav><div class=\"content\">";

    /* ---- Overview ---- */
    h += view("overview", "Overview", who.length ? who.join(". ") : "What the public record shows, and where your work belongs next.",
      '<div class="cols">' +
      '<section class="pnl pnl--flush c12"><div class="kpis">' +
        kpi(coverage.length, "Earned mentions", "Verified") + kpi(presence.length, "Profiles you own", "Verified") + kpi(work.length, "Pages of your work", "Verified") +
        kpi(dirs.length, "Story angles", free ? "1 unlocked" : "Locked") + kpi(dests.length, "Destinations matched", free ? "1 unlocked" : "Locked") + "</div></section>" +
      '<section class="pnl c7">' + head("Lead opportunity", "Opportunity Radar") + oppCard(dests[0], 0, true) + "</section>" +
      '<section class="pnl c5">' + head("What we found", "Only what we verified") + mixHtml() + (outlets.length ? '<p class="evhead" style="margin-top:18px">Seen on</p><div class="tags">' + outlets.slice(0, 8).map(function (o) { return '<span class="tag">' + esc(o) + "</span>"; }).join("") + "</div>" : "") + "</section>" +
      '<section class="pnl c7">' + head("Lead angle", "Story Engine") + angleCard(dirs[0], 0, true) + "</section>" +
      '<section class="pnl c5">' + head("What your firm did", fmtDur(d)) + feedHtml(d) + "</section>" +
      (g.next_move ? '<section class="pnl c12 ' + (g.next_move.locked ? "lock lk-card" : "") + '"' + (g.next_move.locked ? " data-unlock" : "") + ">" + head("Your free next move", "Do it yourself today") +
        (g.next_move.locked ? '<div class="blurred" aria-hidden="true">' + ph(2, [62, 40]) + "</div>" + lockBadge(lockT, "One concrete move you can make today")
          : '<div class="feat"><h2>' + esc(g.next_move.action) + "</h2><p>" + esc(g.next_move.why) + '</p><div class="acts"><button class="btn btn--ghost btn--sm" type="button" data-pay>Have your firm do it</button></div></div>') + "</section>" : "") +
      "</div>");

    /* ---- Mentions ---- */
    var rows = [].concat(coverage.map(function (x) { return [x, "coverage"]; }), presence.map(function (x) { return [x, "presence"]; }), work.map(function (x) { return [x, "work"]; }));
    h += view("mentions", "Mentions", "Every mention and profile we verified, labelled earned, owned or paid.",
      '<section class="pnl pnl--flush"><div class="filters" role="group" aria-label="Filter">' +
      fbtn("all", "All", rows.length, true) + fbtn("coverage", "Coverage", coverage.length) + fbtn("presence", "Your channels", presence.length) + fbtn("work", "Your work", work.length) + "</div>" +
      (rows.length ? '<table class="tbl" id="mtbl"><thead><tr><th>Source</th><th>What it says</th><th class="hide-sm">Label</th><th class="r"></th></tr></thead><tbody>' +
        rows.map(function (r) { var x = r[0];
          if (x.locked) return '<tr class="is-lk" data-g="' + r[1] + '"><td class="src">' + esc(x.domain || "Source") + '</td><td><div class="blurred" aria-hidden="true">' + ph(1, [55 + (x.w || 0)]) + '</div></td><td class="hide-sm">' + chip(x.origin, x.label) + '</td><td class="r"><span class="lock__icon lock__icon--sm" style="display:inline-flex">' + PM.lockIcon + "</span></td></tr>";
          return '<tr class="' + ul("") + '" data-g="' + r[1] + '"><td class="src">' + esc(PM.host(x.url) || "Source") + (x.source_title ? "<small>" + esc(String(x.source_title).slice(0, 40)) + "</small>" : "") + '</td><td class="txt">' + esc(x.claim) + '</td><td class="hide-sm">' + chip(x.origin, x.label) + '</td><td class="r">' + srcLink(x.url) + "</td></tr>";
        }).join("") + "</tbody></table>" : '<p class="empty-s">No mentions verified in this pass. That is exactly what your firm goes after.</p>') +
      (rows.length && rows[0][0].locked ? lockbar("Sources are visible. Save your brief to read every line.") : "") + "</section>");

    /* ---- Opportunities ---- */
    h += view("opps", "Opportunities", "Matched to your verified work. Rules and deadlines are rechecked before anything goes out.",
      '<section class="pnl pnl--flush">' + (dests.length ? '<table class="tbl"><thead><tr><th>#</th><th>Destination</th><th>Type</th><th class="hide-sm">Status</th><th class="r"></th></tr></thead><tbody>' +
        dests.map(function (x, i) {
          if (x.locked) return '<tr class="is-lk lk-row" data-unlock style="cursor:pointer"><td>' + (i + 1) + '</td><td><div class="blurred" aria-hidden="true">' + ph(1, [70]) + "</div></td><td>" + chip("owned", outLabel(x.output_class)) + '</td><td class="hide-sm">Locked</td><td class="r"><span class="lock__icon lock__icon--sm" style="display:inline-flex">' + PM.lockIcon + "</span></td></tr>";
          return '<tr class="' + ul("") + '"><td>' + (i + 1) + '</td><td class="src">' + esc(x.name) + "</td><td>" + chip("owned", outLabel(x.output_class)) + '</td><td class="hide-sm"><span class="pill pill--muted"><i></i>Candidate</span></td><td class="r">' + srcLink(x.url) + "</td></tr>";
        }).join("") + "</tbody></table>" + (dests.some(function (x) { return x.locked; }) ? lockbar(free ? "Your firm unlocks every match and works them weekly." : "Save your brief to see names, fit and a drafted pitch.") : "")
        : '<p class="empty-s">No destination matched strongly enough yet. Your firm keeps the Radar running.</p>') + "</section>" +
      (dests[0] && !dests[0].locked ? '<div class="cols" style="margin-top:16px"><section class="pnl c12">' + head(dests[0].name, "Opportunity 01") + oppCard(dests[0], 0, false) + "</section></div>" : ""));

    /* ---- Angles & Pitches ---- */
    h += view("angles", "Angles & Pitches", "Story angles drawn from your own work, and pitches drafted in your voice.",
      '<div class="cols">' + (dirs.length ? dirs.map(function (x, i) { return '<section class="pnl ' + (i === 0 && !x.locked ? "c12" : "c6") + (x.locked ? " lock lk-card" : "") + '"' + (x.locked ? " data-unlock" : "") + ">" + head("Angle " + String(i + 1).padStart(2, "0"), x.locked ? "" : "Story Engine") + angleCard(x, i, false) + "</section>"; }).join("")
        : '<section class="pnl c12"><p class="empty-s">Not enough verified evidence for an angle yet.</p></section>') +
      '<div class="c12" id="pitch-slot">' + (c.pitch && !c.pitch.locked ? pitchHtml(c.pitch, dests[0]) : (dests[0] && !dests[0].locked ? '<section class="pnl">' + head("Pitch to " + dests[0].name, "Draft") + '<p class="small" style="margin:0 0 14px">One short pitch in your voice, grounded only in what we verified. Nothing is sent without your approval.</p><button class="btn btn--ink btn--sm" type="button" data-pitch>Draft my pitch <span class="arr">→</span></button></section>' : "")) + "</div>" +
      '<div class="c12" id="pack-slot">' + (c.artifact && !c.artifact.locked ? packHtml(c.artifact) : "") + "</div></div>");

    /* ---- Credibility ---- */
    var conf = (s.identities && s.identities.confirmed) || [];
    h += view("cred", "Credibility", "The gaps between you and the places you belong.",
      '<div class="cols"><section class="pnl c7">' + head("Credibility gaps", gaps.length + " found") +
        (gaps.length ? gaps.map(function (x, i) { return typeof x === "string" ? '<div class="gap-row ' + ul("") + '"><span class="n">' + (i + 1) + "</span><span>" + esc(x) + "</span></div>"
          : '<div class="gap-row lk-card" data-unlock><span class="n">' + (i + 1) + '</span><div class="blurred" aria-hidden="true" style="margin:0">' + ph(2, [88, 54]) + "</div></div>"; }).join("") : '<p class="small">No gaps flagged in this pass.</p>') +
        (dests[0] && !dests[0].locked && dests[0].missing_proof ? '<div class="gap-row"><span class="n">' + (gaps.length + 1) + "</span><span>For " + esc(dests[0].name) + ": " + esc(dests[0].missing_proof) + "</span></div>" : "") +
        (gaps.length && typeof gaps[0] !== "string" ? lockbar(lockT) : "") + "</section>" +
      '<section class="pnl c5">' + head("Profile mix", "Earned · owned · paid") + mixHtml() +
        '<p class="evhead" style="margin-top:18px">Confirmed identity</p>' + (conf.length ? '<div class="tags">' + conf.map(function (i) { return '<span class="tag">' + esc(i.value || i.kind) + "</span>"; }).join("") + "</div>" : '<p class="small" style="margin:0">Add one link that is yours to confirm it.</p>') + "</section></div>");

    /* ---- Route ---- */
    var lanes = [["Now", "This week"], ["Prepare next", "Material in your words"], ["After your approval", "Pitches and submissions"], ["Monitor", "Placement Proof"]];
    h += view("route", "Route", "The plan your firm runs for you, week after week.",
      '<div class="board">' + lanes.map(function (l) { return '<div class="lane"><h3>' + l[0] + "<span>" + l[1] + "</span></h3>" + '<div class="card-s"><div class="blurred" aria-hidden="true">' + ph(2, [80, 50]) + '</div></div><div class="card-s"><div class="blurred" aria-hidden="true">' + ph(2, [64, 40]) + "</div></div></div>"; }).join("") +
      '<div class="board__lock"><div class="pnl"><span class="lock__icon" style="margin:0 auto 12px">' + PM.lockIcon + '</span><h2 style="font:700 18px/1.3 var(--sans);margin:0 0 6px;letter-spacing:-.015em">Your firm runs this route</h2><p class="small" style="margin:0 0 16px">Every week it moves each item from Now to Verified. You approve anything that goes out.</p><button class="btn btn--sm" type="button" data-pay>Hire your PR firm <span class="arr">→</span></button></div></div></div>');

    h += '<p class="disc">' + (c.disclaimers || []).map(esc).join(" ") + "</p></div>";

    /* ---- Right rail ---- */
    h += '<aside class="side" aria-label="Your firm">' +
      (free ? "" : '<section class="pnl savep" id="savep"><div class="savep__top"><img src="/a/prmonster-monster-512.webp" alt=""><h2>Your brief is ready. Save it to unlock.</h2></div><p>Free. A one-tap link to your inbox, no password.</p><form id="savep-f" novalidate><div class="field"><input id="savep-em" type="email" autocomplete="email" placeholder="you@yourdomain.com" aria-label="Email address" required><button class="btn">Unlock my brief</button></div><p class="field-msg" id="savep-m" aria-live="polite"></p></form></section>') +
      '<section class="hire"><img class="hire__mon" src="/a/prmonster-monster-512.webp" alt=""><p class="eyebrow">Hire your PR firm</p><h2>This was one scan. Imagine it every week.</h2><p>Your firm finds where you belong, writes it in your words, pitches it and proves what lands.</p>' +
        '<div class="tier"><b>Starter</b><span class="pr">$25<small>/mo</small></span><span>Radar, pitches to approve, profile upgrades, Placement Proof</span></div>' +
        '<div class="tier"><b>Pro</b><span class="pr">$100<small>/mo</small></span><span>Plus autonomous outreach, expert quotes, backlinks, AI citations</span></div>' +
        '<button class="btn" type="button" data-pay>Hire your PR firm <span class="arr">→</span></button><p class="hire__terms">No guaranteed coverage. Nothing goes out without your approval. Cancel anytime.</p></section>' +
      '<section class="pnl">' + head("Your firm's desks", "") + '<ul class="powers-s">' +
        pw("Press Scan", "Ran just now", "chip--live") + pw("Opportunity Radar", "Starter") + pw("Story Engine", free ? "1 angle free" : "Starter") + pw("Autonomous Outreach", "Pro") + pw("Placement Proof", "Starter") + pw("Credibility Builder", "Starter") + "</ul></section></aside></div>";

    var R = $("#reveal"); R.innerHTML = h;
    document.body.classList.add("is-app");
    wire(d);

    function view(k, title, sub, body) { return '<section class="view" data-view="' + k + '" role="tabpanel"' + (k === current ? "" : " hidden") + '><div class="vh"><div><h1>' + esc(title) + "</h1><p>" + esc(sub) + "</p></div></div>" + body + "</section>"; }
    function head(t, m) { return '<div class="pnl__h"><h3 class="pnl__t">' + esc(t) + '</h3><span class="pnl__m">' + esc(m || "") + "</span></div>"; }
    function kpi(n, l, sub) { return '<div class="kpi"><div class="kpi__v" data-to="' + (+n || 0) + '">0</div><div class="kpi__l">' + esc(l) + '</div><div class="kpi__s">' + esc(sub) + "</div></div>"; }
    function fbtn(k, l, n, on) { return '<button class="fbtn" type="button" data-f="' + k + '" aria-pressed="' + !!on + '">' + esc(l) + "<b>" + n + "</b></button>"; }
    function lockbar(t) { return '<div class="lockbar"><p><span class="lock__icon lock__icon--sm">' + PM.lockIcon + "</span>" + esc(t) + '</p><button class="btn btn--ink btn--sm" type="button" data-unlock>' + (free ? "Hire your PR firm" : "Unlock my brief") + "</button></div>"; }
    function pw(n, t, cls) { return "<li><span>" + esc(n) + '</span><span class="chip ' + (cls || "") + '">' + esc(t) + "</span></li>"; }
    function mixHtml() {
      var keys = Object.keys(ORIGIN).filter(function (k) { return mix[k]; });
      if (!keys.length) return '<p class="small" style="margin:0">Nothing verified yet.</p>';
      return '<div class="mix__bar" role="img" aria-label="Mix of what we found">' + keys.map(function (k) { return '<span style="flex:' + mix[k] + ";background:" + ORIGIN[k][1] + '"></span>'; }).join("") + '</div><ul class="legend">' +
        keys.map(function (k) { return '<li><i style="background:' + ORIGIN[k][1] + '"></i>' + esc(ORIGIN[k][0]) + "<b>" + mix[k] + "</b></li>"; }).join("") + "</ul>";
    }
    function oppCard(x, i, compact) {
      if (!x) return '<p class="small" style="margin:0">No destination matched strongly enough yet.</p>';
      if (x.locked) return '<div class="lock lk-card" data-unlock style="min-height:150px">' + chip("owned", outLabel(x.output_class)) + '<div class="blurred" aria-hidden="true" style="margin-top:14px"><span class="ph ph--title" style="width:56%"></span>' + ph(2) + "</div>" + lockBadge(lockT, "Name, fit and a drafted pitch") + "</div>";
      var url = PM.safeUrl(x.url);
      return '<div class="feat ' + ul("") + '">' + chip("owned", outLabel(x.output_class)) + (compact ? "<h2>" + esc(x.name) + "</h2>" : '<div style="height:10px"></div>') + "<p>" + esc(x.fit_reason) + cites(x.evidence_ids) + "</p>" +
        (compact ? "" : '<dl class="kv"><dt>Still needed</dt><dd>' + esc(x.missing_proof) + "</dd>" + (x.access ? "<dt>Access</dt><dd>" + esc(x.access) + "</dd>" : "") + "<dt>Status</dt><dd>" + esc(x.note || "Candidate") + "</dd></dl>") +
        '<div class="acts"><button class="btn btn--ink btn--sm" type="button" data-pitch>' + (c.pitch && !c.pitch.locked ? "Open the drafted pitch" : "Draft my pitch") + ' <span class="arr">→</span></button>' + (url ? '<a class="link small" rel="nofollow noopener noreferrer" target="_blank" href="' + esc(url) + '">Their guidelines</a>' : "") + "</div></div>";
    }
    function angleCard(x, i, compact) {
      if (!x) return '<p class="small" style="margin:0">Not enough verified evidence for an angle yet.</p>';
      if (x.locked) return (compact ? '<div class="lock lk-card" data-unlock style="min-height:150px">' : "<div>") + '<div class="blurred" aria-hidden="true"><span class="ph ph--title" style="width:78%"></span>' + ph(2) + "</div>" + lockBadge(lockT, "Headline and the evidence behind it") + "</div>";
      var ev = (x.evidence_ids || []).filter(function (k) { return U[k]; }).slice(0, compact ? 0 : 4);
      return '<div class="feat ' + ul("") + '"><h2>' + esc(x.headline) + "</h2><p>" + esc(x.why) + cites(x.evidence_ids) + "</p>" +
        (compact ? "" : '<div class="q"><b>In your own words</b>' + esc(x.question) + "</div>" + (ev.length ? '<p class="evhead" style="margin-top:16px">The evidence</p><ul class="evlist">' + ev.map(function (k) { var e = U[k], u = PM.safeUrl(e.url); return "<li>" + esc(e.claim) + (u ? '<a rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '">' + esc(PM.host(u)) + " " + PM.arrowOut + "</a>" : "") + "</li>"; }).join("") + "</ul>" : "")) +
        '<div class="acts">' + (compact ? '<button class="btn btn--ghost btn--sm" type="button" data-go="angles">Open angle</button>' : '<button class="btn btn--ghost btn--sm" type="button" data-pack>' + (c.artifact && !c.artifact.locked ? "Rebuild the evidence pack" : "Build my evidence pack") + "</button>") + "</div></div>";
    }
  }
  function fmtWhen(iso) { var t = Date.parse(iso); if (isNaN(t)) return "recently"; var dt = new Date(t); return dt.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + ", " + dt.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }); }
  function fmtDur(d) { var a = Date.parse(d.scan.created_at), b = Date.parse(d.scan.completed_at); return !isNaN(a) && !isNaN(b) && b > a ? "Finished in " + fmtClock(b - a) : "Five desks"; }
  function feedHtml(d) {
    var t0 = Date.parse(d.scan.created_at);
    var NAMES = { identity: "Identity desk", coverage: "Press desk", work_evidence: "Archive desk", opportunity: "Radar desk", comparable: "Benchmark desk", result: "Brief written" };
    var items = (d.events || []).filter(function (e) { return (e.data && e.data.state && NAMES[e.stage]) || e.kind === "result"; }).slice(-7);
    if (!items.length) return '<p class="small" style="margin:0">The desks finished this scan.</p>';
    return '<ul class="feed">' + items.map(function (e) { var tt = Date.parse(e.created_at);
      return "<li><time>" + (!isNaN(t0) && !isNaN(tt) ? fmtClock(tt - t0) : "") + '</time><span class="ok">' + PM.check + "</span><div><b>" + esc(NAMES[e.stage] || "Brief") + "</b> <span>" + esc(e.kind === "result" ? "Your brief is ready" : humanLine(e.stage, e.message)) + "</span></div></li>"; }).join("") + "</ul>";
  }

  function pitchHtml(p, dest) {
    var paras = String(p.body || "").split(/\n{2,}|\n/).filter(Boolean).map(function (x) { return "<p>" + esc(x).replace(/\[([^\]]{1,80})\]/g, "<mark>[$1]</mark>") + "</p>"; }).join("");
    return '<section class="pnl settle" id="pitch"><div class="pnl__h"><h3 class="pnl__t">Pitch to ' + esc(dest && dest.name || p.destination || "") + '</h3><span class="chip chip--draft"><i></i>Draft · awaiting your approval</span></div>' +
      '<p class="pitch__subj"><span>Subject</span>' + esc(p.subject) + '</p><div class="pitch__text">' + paras + "</div>" +
      ((p.cites || []).length ? '<p class="evhead" style="margin-top:18px">Grounded in</p><ul class="evlist">' + p.cites.map(function (e) { var u = PM.safeUrl(e.url); return "<li>" + esc(e.claim) + (u ? '<a rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '">' + esc(PM.host(u)) + " " + PM.arrowOut + "</a>" : "") + "</li>"; }).join("") + "</ul>" : "") +
      '<div class="acts"><button class="btn btn--sm" type="button" data-pay data-why="send">Approve and send <span class="arr">→</span></button><button class="btn btn--ghost btn--sm" type="button" id="copy-b">Copy draft</button><button class="btn btn--ghost btn--sm" type="button" data-pitch>Redraft</button><span class="meta">Highlighted brackets are yours to fill. ' + esc(p.note || "") + "</span></div></section>";
  }
  function packHtml(A) {
    return '<section class="pnl pack settle" id="pack"><div class="pnl__h"><h3 class="pnl__t">Evidence pack · ' + esc(A.title) + '</h3><span class="pnl__m">Free</span></div><p class="small" style="margin:0 0 16px;color:var(--body)">' + esc(A.angle) + '</p><div class="cols">' +
      '<div class="c6"><p class="evhead">What you can already show</p><ul class="evlist">' + (A.can_show || []).map(function (x) { var u = PM.safeUrl(x.url); return "<li>" + esc(x.claim) + (u ? '<a rel="nofollow noopener noreferrer" target="_blank" href="' + esc(u) + '">' + esc(PM.host(u)) + " " + PM.arrowOut + "</a>" : "") + "</li>"; }).join("") + "</ul>" +
      '<p class="evhead" style="margin-top:18px">Answer in your own words</p><ol>' + (A.questions || []).map(function (q) { return "<li><span>" + esc(q) + "</span></li>"; }).join("") + "</ol></div>" +
      '<div class="c6"><p class="evhead">Outline</p><ol>' + (A.outline || []).map(function (o) { return "<li><span><b>" + esc(o.heading) + "</b>" + (o.needs_input ? ' <span class="chip chip--draft" style="height:20px;font-size:11px">needs your input</span>' : "") + "<br>" + esc(o.contents) + "</span></li>"; }).join("") + "</ol></div></div>" +
      '<p class="meta" style="margin:14px 0 0">' + esc(A.note || "") + "</p></section>";
  }

  function go(v) {
    current = v;
    $$(".tab").forEach(function (t) { t.setAttribute("aria-selected", String(t.getAttribute("data-v") === v)); });
    $$(".view").forEach(function (s) { s.hidden = s.getAttribute("data-view") !== v; });
    var tab = $('.tab[data-v="' + v + '"]'); if (tab && tab.scrollIntoView && window.innerWidth < 861) tab.scrollIntoView({ inline: "center", block: "nearest" });
    window.scrollTo({ top: 0, behavior: PM.reduce ? "auto" : "smooth" });
  }
  function wire(d) {
    var free = d.access !== "anon";
    $$(".kpi__v").forEach(function (n, i) { setTimeout(function () { PM.count(n, n.getAttribute("data-to")); }, PM.reduce ? 0 : 150 + i * 80); });
    $$(".tab").forEach(function (t) { t.addEventListener("click", function () { go(t.getAttribute("data-v")); }); });
    $$("[data-go]").forEach(function (b) { b.addEventListener("click", function () { go(b.getAttribute("data-go")); }); });
    $$(".fbtn").forEach(function (b) { b.addEventListener("click", function () { var f = b.getAttribute("data-f");
      $$(".fbtn").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      $$("#mtbl tbody tr").forEach(function (r) { r.hidden = f !== "all" && r.getAttribute("data-g") !== f; }); }); });
    $$("[data-unlock]").forEach(function (el) {
      var fn = function (e) { if (e.target.closest("a")) return; free ? openPay() : nudgeSave(); };
      el.addEventListener("click", fn); if (!/BUTTON|TR/.test(el.tagName)) { el.setAttribute("tabindex", "0"); el.setAttribute("role", "button"); }
      el.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(e); } });
    });
    $$("#reveal [data-pay]").forEach(function (b) { b.addEventListener("click", function () { openPay(b.getAttribute("data-why")); }); });
    $$("[data-pack]").forEach(function (pb) { pb.addEventListener("click", function () { busy(pb, "Building your evidence pack");
      api("/direction", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ index: 0 }) }).then(function (r) { return r.json().then(function (j) { return { r: r, j: j }; }); })
        .then(function (x) { if (x.r.ok && x.j.artifact) { $("#pack-slot").innerHTML = packHtml(x.j.artifact); done(pb, "Rebuild the evidence pack"); $("#pack").scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "start" }); }
          else { done(pb, "Build my evidence pack"); PM.toast(x.r.status === 429 ? "One moment. Try again in a minute." : x.r.status === 403 ? "Save your brief first." : "We could not build it just now. Try again."); } })
        .catch(function () { done(pb, "Build my evidence pack"); PM.toast("Network hiccup. Try again."); }); }); });
    wirePitch(d);
    if (!free) { if (window.matchMedia("(max-width: 860px)").matches) showSave(); wireSaveForm("#savep-f", "#savep-em", "#savep-m", "#savep"); } else hideSave();
  }
  function wirePitch(d) {
    $$("[data-pitch]").forEach(function (tb) { tb.onclick = function () {
      if (d.brief.content.pitch && !d.brief.content.pitch.locked && tb.closest("[data-view='overview'],[data-view='opps']")) { go("angles"); setTimeout(function () { var p = $("#pitch"); if (p) p.scrollIntoView({ block: "start" }); }, 50); return; }
      if (!$('[data-view="angles"]').hidden || true) go("angles");
      var t2 = $("#pitch-slot [data-pitch]") || tb; busy(t2, "Drafting in your voice");
      api("/pitch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ index: 0 }) }).then(function (r) { return r.json().then(function (j) { return { r: r, j: j }; }); })
        .then(function (x) { if (x.r.ok && x.j.pitch) { d.brief.content.pitch = x.j.pitch; $("#pitch-slot").innerHTML = pitchHtml(x.j.pitch, (d.brief.content.strategy.destinations || [])[0]); wirePitch(d); $("#pitch").scrollIntoView({ behavior: PM.reduce ? "auto" : "smooth", block: "start" }); }
          else { done(t2, "Draft my pitch"); PM.toast(x.r.status === 429 ? "One moment. Try again in a minute." : "We could not draft it just now. Try again."); } })
        .catch(function () { done(t2, "Draft my pitch"); PM.toast("Network hiccup. Try again."); }); }; });
    $$("#pitch-slot [data-pay]").forEach(function (b) { b.onclick = function () { openPay("send"); }; });
    var cb = $("#copy-b"); if (cb) cb.onclick = function () { var p = $("#pitch"); var txt = $(".pitch__subj", p).textContent.replace(/^Subject/, "Subject: ") + "\n\n" + $$(".pitch__text p", p).map(function (x) { return x.textContent; }).join("\n\n");
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { PM.toast("Draft copied."); }, function () { PM.toast("Select the text to copy it."); }); };
  }
  function busy(b, label) { b.disabled = true; b._h = b.innerHTML; b.innerHTML = '<span class="spinner' + (/ghost/.test(b.className) ? " spinner--ink" : "") + '"></span>' + esc(label) + "…"; }
  function done(b, label) { b.disabled = false; b.innerHTML = esc(label) + (/btn--ink/.test(b.className) ? ' <span class="arr">→</span>' : ""); }

  /* ---------------- Save sheet (anonymous) ---------------- */
  function showSave() { var s = $("#save"); s.hidden = false; document.body.classList.add("has-sheet"); requestAnimationFrame(function () { requestAnimationFrame(function () { s.classList.add("is-open"); }); }); }
  function hideSave() { var s = $("#save"); s.classList.remove("is-open"); document.body.classList.remove("has-sheet"); setTimeout(function () { s.hidden = true; }, 600); }
  function nudgeSave() { var p = $("#savep"); if (p && p.offsetParent && window.innerWidth > 860) { p.classList.remove("settle"); void p.offsetWidth; p.classList.add("settle"); var i = $("#savep-em"); if (i) i.focus({ preventScroll: false }); return; } var s = $("#save"); s.classList.remove("pulse"); void s.offsetWidth; if (!PM.reduce) s.classList.add("pulse"); $("#save-em") && $("#save-em").focus({ preventScroll: true }); }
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
            box.innerHTML = '<div class="savep__top settle"><img src="/a/obj-verified-hd.webp" alt="" style="width:44px;height:auto"><div><h2 style="font:700 17px/1.25 var(--sans);margin:0">Check your inbox.</h2><p style="margin:4px 0 0;font-size:13px;color:var(--muted)">We sent a one-tap link to ' + esc(em) + ". It brings you right back here, unlocked.</p></div></div>"; }); }
          else { b.disabled = false; b.innerHTML = lbl; m.className = "field-msg is-err"; m.textContent = r.status === 429 ? "Too many emails right now. Try again in a few minutes." : "We could not send the email. Try again."; }
        }).catch(function () { b.disabled = false; b.innerHTML = lbl; m.className = "field-msg is-err"; m.textContent = "Network hiccup. Try again."; });
    });
  }
  wireSaveForm("#save-f", "#save-em", "#save-m");

  /* ---------------- Paywall (shared, in ui.js) ---------------- */
  function openPay(why) { PM.openPay(why); }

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
    var swap = function () { $("#theatre").hidden = true; $("#reveal").hidden = false; render(d); window.scrollTo(0, 0); };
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
