/* PRmonster lab /app-brief (2026-11-28). Runs BEFORE the original live brief script, unchanged in design.
   It answers the page's own API calls from the real Aloya brief (v6, c5aa0156, scan <scan-id>, paid view: nothing blurred)
   and plays simulated updates through the page's own renderer and rescore UI. Everything simulated is tagged in the page. */
(function () {
  "use strict";
  var B0 = window.__BRIEF, HIST = window.__HIST, clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var S = { B: clone(B0), v: B0.version, log: [], answered: {}, rescore: null, step: 0 };
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function dims(B) { return B.score.dimensions; }
  function setCheck(B, dim, id, pts, detail) { var d = dims(B)[dim], c = d.checks.filter(function (x) { return x.id === id; })[0]; var was = c.points;
    c.points = pts; c.passed = pts > 0; if (detail) c.detail = detail; d.score += pts - was; B.score.total += pts - was; return { label: c.label, from: was, to: pts, max: c.max }; }
  var USAGE_Q = "00000000-0000-0000-0000-000000000000";
  var now = function () { var d = new Date(); return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };

  // ---------- the scripted updates (each one is a cause, a decision by the Brief Editor, and a "What changed" line)
  var STEPS = [
    { cause: "You approved the Cyprus Tech Ecosystem Map listing and we submitted it.", apply: function (B) {
        var p1 = B.named.filter(function (n) { return n.id === "p1"; })[0];
        B.named.forEach(function (n) { n.fm = n.id === "p1"; });
        B.first_move = { action: "Finish the IDEA Innovation Center 12th cycle application before 12 Feb 2027.", why: "It is the strongest open call for an early Cyprus tech venture: \u20ac20,000 seed funding, 9 months of mentoring and workspace. Four answers need your words.", minutes: 45 };
        B.first_move_place = p1; B.version += 1;
        return { line: "Your first move is now the IDEA application. It closes on 12 Feb 2027.", sub: "A submitted listing does not move your score. It counts once it is live.", changed: [".fmv"] }; } },
    { cause: "Your Cyprus Tech Ecosystem Map listing went live.", apply: function (B) {
        var mv = setCheck(B, "findability", "listings", 3, "1 directories");
        B.headline = "Aloya CY runs a transit app with one listing and no outside proof yet";
        B.summary = "Aloya CY is now listed on the Cyprus Tech Ecosystem Map. It still has no outside proof or press coverage. Verified usage figures and a second regional listing are the fastest way to build trust.";
        B.fixes = B.fixes.map(function (f) { return f.dimension === "findability" ? { issue: "Missing from most regional startup directories", why: "You are on the Cyprus Tech Ecosystem Map now. The SFC CY startup directory does not list you yet.", fix: "Submit Aloya CY to the SFC CY startup directory.", dimension: "findability" } : f; });
        B.version += 1;
        return { line: mv.label + " went from " + mv.from + " to " + mv.to + " of " + mv.max + ".", sub: "A listing you submitted counts as findability, not as outside proof.", moved: mv, changed: [".c-h1", ".c-sum", "#pn-hold .fd:nth-child(2)"] }; } },
    { cause: "Weekly recheck of your site and listings.", apply: function (B) {
        return { line: "Nothing changed, so your brief stays as it is.", sub: "We read 6 of your pages again and opened your listing.", none: true, changed: [] }; } }
  ];

  // ---------- fake API: only the calls the original page makes
  var ofetch = window.fetch.bind(window);
  function J(o, st) { return Promise.resolve(new Response(JSON.stringify(o), { status: st || 200, headers: { "content-type": "application/json" } })); }
  window.fetch = function (u, o) { u = String(u);
    if (/\/api\/v3\/scans\/[^/]+\/brief$/.test(u)) return J(S.B);
    if (/\/api\/me$/.test(u)) return J({}, 401);
    if (/\/api\/billing\/me$/.test(u)) return J({ enabled: true, signed_in: true, active: true, plan: "starter" });
    if (/\/api\/scans\/[^/]+\/answers$/.test(u)) { var a = []; try { a = JSON.parse(o.body).answers || []; } catch (e) {}
      a.forEach(function (x) { S.answered[x.id] = x.answer; }); S.rescore = { t0: Date.now(), ans: a }; return J({ ok: true }, 202); }
    if (/\/api\/scans\/[^/]+\/rescore$/.test(u)) return J(rescoreState());
    if (/\/api\/(waitlist|billing\/checkout)/.test(u)) return J({ error: "lab" }, 409);
    return ofetch(u, o); };

  function rescoreState() { var R = S.rescore; if (!R) return { state: "none" };
    var t = (Date.now() - R.t0) / 1000, usage = R.ans.some(function (x) { return x.id === USAGE_Q && x.answer; });
    var checks = usage ? [{ label: "Numbers anyone can check" }] : [{ label: "Someone independent vouches for you" }];
    var steps = [{ text: "Fact-checker reads your answer", state: t > 4 ? "done" : "working" }, { text: "Scorer reruns the checks it touches", state: t > 8 ? "done" : t > 4 ? "working" : "queued" },
      { text: "Copy chief updates the lines that changed", state: t > 11 ? "done" : t > 8 ? "working" : "queued" }];
    if (t < 2) return { state: "queued", checks: checks };
    if (t < 11.5) return { state: "running", elapsed_s: Math.round(t), checks: checks, steps: steps };
    if (!R.done) { R.done = true; var before = S.B.score.total, B = clone(S.B), mv = [];
      B.questions = B.questions.filter(function (q) { return !(q.id in S.answered); });
      if (usage) { mv.push(setCheck(B, "proof", "numbers", 7, "2 figures (including your answers)")); B.fixes = B.fixes.filter(function (f) { return !/performance numbers/i.test(f.issue); }); }
      B.version += 1; S.B = B; R.before = before; R.after = B.score.total; R.moved = mv;
      log({ cause: "You answered " + (R.ans.length === 1 ? "a question" : R.ans.length + " questions") + ".",
        line: usage ? mv[0].label + " went from " + mv[0].from + " to " + mv[0].to + " of " + mv[0].max + "." : "Nothing new could be verified from your answer yet.",
        sub: usage ? "Your own figure counts as yours, not as outside proof." : "A public link that names you would count. You can add one anytime.", from: before, to: B.score.total, none: !usage }); }
    return { state: "done", checks: checks, before: { total: R.before }, after: { total: R.after }, moved: R.moved, steps: steps }; }

  // ---------- "What changed": one line at the top after each update, with the full history under it
  function E(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function score(e) { return e.from != null && e.to !== e.from ? " Your score went from " + e.from + "\u00a0to\u00a0" + e.to + "." : ""; }
  function drawChg(fresh) {
    var box = document.getElementById("chg"); if (!box) return; var last = S.log[S.log.length - 1], sc = last ? score(last).trim() : "";
    var head = last ? '<p class="wc-l"><span class="w">' + E(sc || last.line) + '</span> <span class="bd">' + E(sc ? last.line : (last.sub || "")) + '</span></p>' +
      '<p class="wc-m s m"><span>' + E(last.cause) + '</span><span class="nw">' + E(last.when) + '</span>' + (last.sim ? '<span class="sim">Simulated</span>' : "")
      : '<p class="wc-l"><span class="w">Up to date.</span> <span class="bd">Your team updates this brief as things happen.</span></p>' +
        '<p class="wc-m s m"><span>Version ' + B0.version + ", " + E(HIST[HIST.length - 1].when) + "</span>";
    head += '<button type="button" class="lnk" id="vhb" aria-expanded="false" aria-controls="vh">Version history</button></p>';
    var rows = S.log.slice().reverse().map(function (e) { return '<li><span class="w num">' + (e.v ? "Version " + e.v : "No new version") + '</span><span class="m">' + E(e.when) + '</span>' + (e.sim ? '<span class="sim">Simulated</span>' : "") +
      '<span class="bd hl">' + E(e.cause) + " " + E(e.line) + score(e) + (e.sub ? " " + E(e.sub) : "") + "</span></li>"; }).join("") +
      HIST.slice().reverse().map(function (h) { return '<li><span class="w num">Version ' + h.v + '</span><span class="m">' + E(h.when) + "</span>" + (h.v === 1 ? '<span class="bd hl">Your first brief.</span>' : "") + "</li>"; }).join("");
    box.innerHTML = '<div class="wc-t">' + window.__MSC + '<div class="wc-b">' + head + '<ol class="vh s" id="vh" hidden>' + rows + "</ol></div></div>";
    var vb = box.querySelector("#vhb"); vb.onclick = function () { var o = vb.getAttribute("aria-expanded") === "true"; vb.setAttribute("aria-expanded", String(!o)); box.querySelector("#vh").hidden = o;
      if (!o && !RM) box.querySelector("#vh").animate([{ opacity: 0, transform: "translateY(-4px)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: "cubic-bezier(.16,1,.3,1)" }); };
    if (fresh && !RM) { box.querySelector(".wc-l").animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 500, easing: "cubic-bezier(.16,1,.3,1)" });
      var m = box.querySelector(".msc"); if (m) { m.classList.remove("wob"); void m.offsetWidth; m.classList.add("wob"); } }
  }
  function log(e) { e.v = e.none ? null : S.B.version; e.when = e.when || "Today, " + now(); e.sim = true; S.log.push(e); drawChg(true); }

  // ---------- apply a new brief version through the original renderer, then let the original score animation move the numbers
  function apply(B, changed, instant) { var PM = window.__PM; if (!PM) return;
    var tab = document.querySelector("[role=tab][aria-selected=true]"), tid = tab && tab.id, y = scrollY, from = PM.cur().score;
    document.body.classList.add("upd");
    var mid = clone(B); if (!instant) mid.score = clone(from);
    PM.render(mid); PM.fitNames(); if (tid) { var t = document.getElementById(tid); if (t) t.click(); } scrollTo(0, y);
    if (!instant) PM.applyScore(B); else PM.setCur(B);
    (changed || []).forEach(function (sel) { var el = document.querySelector(sel); if (el) { el.classList.remove("chg"); void el.offsetWidth; el.classList.add("chg"); } }); }
  function next(instant) { var st = STEPS[S.step]; if (!st) return false; S.step++;
    var B = clone(S.B), before = B.score.total, r = st.apply(B); B.questions = B.questions.filter(function (q) { return !(q.id in S.answered); });
    if (!r.none) { S.B = B; apply(B, r.changed, instant); }
    log({ cause: st.cause, line: r.line, sub: r.sub, from: before, to: B.score.total, none: r.none });
    var b = document.getElementById("lnext"); if (b) { b.textContent = STEPS[S.step] ? "Play the next update" : "All updates played"; b.disabled = !STEPS[S.step]; } return true; }
  window.__LAB = { next: next, drawChg: drawChg, S: S,
    boot: function () { drawChg(false); var q = new URLSearchParams(location.search), n = +q.get("u") || 0; for (var i = 0; i < n; i++) next(true);
      var b = document.getElementById("lnext"); if (b) b.onclick = function () { next(false); };
      var r = document.getElementById("lreset"); if (r) r.onclick = function () { location.replace(location.pathname); }; } };
})();
