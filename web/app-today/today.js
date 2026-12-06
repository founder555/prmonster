// PRmonster Today (plan 39 A3; impact redesign 2026-12-06 from lab/today-impact premium.js). Large title collapse, pull to
// refresh, times in the viewer's zone, favicons that fall back to a neutral glyph, count-ups, chart draw-in and scrub, ring
// and gauge fill, the approval pass (swipe left skips with a reason, right approves only when nothing is missing), sheets.
// Every write goes to an existing endpoint and binds to the exact words shown (hash): POST /api/app/approvals/:id/decide,
// /api/pitches/:id/edit, /approve, /reject. Nothing sends. Reduced motion or "#still": everything in its final state at once.
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var nav = $("#nav"), lt = $("#lt"), ptr = $("#ptr"), SID = document.body.getAttribute("data-subject") || "";
  var still = location.hash.indexOf("still") >= 0 || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  document.body.classList.add(still ? "still" : "js");
  function toast(m) { var t = $("#toast"); if (!t) return; t.textContent = m; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove("on"); }, 2400); }
  function post(u, b) {
    return fetch(u, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(b || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || String(r.status)); e.status = r.status; throw e; } return j; }); });
  }
  function why(e) {
    var s = e && e.status, c = e && e.message;
    if (s === 402) return "This workspace is view only. Approving needs an active plan.";
    if (c === "placeholders_open") return "There is still a line only you can write. Open it in Review.";
    if (c === "stale" || c === "hash_mismatch") return "These words changed since you opened them. Refresh to see the new version.";
    if (c === "edit_refused") return "Your team could not use that line as written. Try it in your own words, without links or numbers it cannot check.";
    if (s === 401) return "You are signed out. Sign in again to continue.";
    return "That did not go through. Nothing was changed. Try again in a moment.";
  }
  // 0. favicons: a site with no icon of its own gets the neutral glyph, never a letter
  function noIcon(img) { var b = img.parentNode; if (b && b.classList) b.classList.add("gen"); img.remove(); }
  $$(".fvb img,.fc img,.wsf img").forEach(function (img) {
    if (img.complete && img.naturalWidth <= 1) noIcon(img); else img.addEventListener("error", function () { noIcon(img); }, { once: true });
    img.addEventListener("load", function () { if (img.naturalWidth <= 1) noIcon(img); }, { once: true });
  });
  // 1. large title collapses into the nav bar
  function onScroll() { if (!lt || !nav) return; nav.classList.toggle("collapsed", lt.getBoundingClientRect().bottom < nav.getBoundingClientRect().bottom + 4); }
  addEventListener("scroll", onScroll, { passive: true }); onScroll();
  // 2. pull to refresh (touch), and the refresh button (pointer)
  var y0 = null;
  addEventListener("touchstart", function (e) { y0 = scrollY <= 0 && !document.body.classList.contains("sheet-on") ? e.touches[0].clientY : null; }, { passive: true });
  addEventListener("touchmove", function (e) { if (y0 !== null && e.touches[0].clientY - y0 > 80 && ptr) ptr.classList.add("on"); }, { passive: true });
  addEventListener("touchend", function () { if (ptr && ptr.classList.contains("on")) setTimeout(function () { location.reload(); }, 300); y0 = null; });
  $$("[data-refresh]").forEach(function (b) { b.addEventListener("click", function () { if (ptr) ptr.classList.add("on"); location.reload(); }); });
  // 3. times in the viewer's zone
  try {
    var hm = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
    var dm = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
    var wd = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
    var full = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
    var key = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" });
    var today = key.format(new Date()), tomorrow = key.format(new Date(Date.now() + 864e5));
    $$("[data-at]").forEach(function (el) {
      var d = new Date(el.getAttribute("data-at")); if (isNaN(d)) return; var f = el.getAttribute("data-fmt"), k = key.format(d);
      if (f === "hm") el.textContent = hm.format(d);
      else if (f === "date") el.textContent = full.format(d).replace(",", "");
      else if (f === "when") el.textContent = k === today ? hm.format(d) : wd.format(d);
      else if (f === "next") { var w = k === today ? "today" : k === tomorrow ? "tomorrow" : dm.format(d); var t = w + " " + hm.format(d); el.textContent = el.getAttribute("data-cap") ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
    });
  } catch (e) {}
  // 4. count-ups (ease out expo), reveal on scroll, draw-in for charts, rings and gauges
  function count(el) {
    if (el._done) return; el._done = true;
    var to = parseFloat(el.getAttribute("data-count")), dec = +el.getAttribute("data-dec") || 0, t0 = performance.now(), dur = 1300 + Math.min(700, to * 30);
    function step(t) { var p = Math.min(1, (t - t0) / dur), e = p === 1 ? 1 : 1 - Math.pow(2, -10 * p); el.textContent = (to * e).toFixed(dec); if (p < 1) requestAnimationFrame(step); }
    el.textContent = (0).toFixed(dec); requestAnimationFrame(step);
  }
  if (!still && "IntersectionObserver" in window) {
    $$(".clip,.hero,.mt,.wallet,.only,.feedsum,div.ev,.rung,.list,.pending").forEach(function (el) { el.classList.add("reveal"); });
    $$(".num").forEach(function (n) { n.textContent = (0).toFixed(+n.getAttribute("data-dec") || 0); });
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) {
      if (!e.isIntersecting) return; var el = e.target; io.unobserve(el); el.classList.add("in");
      $$(".num", el).forEach(count); if (el.classList.contains("num")) count(el);
    }); }, { threshold: 0.15, rootMargin: "0px 0px -6% 0px" });
    $$(".reveal,[data-anim],.num").forEach(function (el) { io.observe(el); });
  }
  // 5. chart scrub: drag (or hover) to read any week; releasing brings back the end point label
  $$(".chart").forEach(function (c) {
    var pts; try { pts = JSON.parse(c.getAttribute("data-pts")); } catch (e) { return; }
    var W = +c.getAttribute("data-w"), H = +c.getAttribute("data-h"), svg = c.querySelector("svg"), cur = svg.querySelector(".cur"), line = cur.querySelector("line"), dot = cur.querySelector("circle"), tip = c.querySelector(".tip"), last = -1;
    function show(cx) {
      var r = svg.getBoundingClientRect(), x = (cx - r.left) / r.width * W, k = 0;
      pts.forEach(function (p, i) { if (Math.abs(p[0] - x) < Math.abs(pts[k][0] - x)) k = i; });
      var p = pts[k]; line.setAttribute("x1", p[0]); line.setAttribute("x2", p[0]); dot.setAttribute("cx", p[0]); dot.setAttribute("cy", p[1]);
      tip.style.left = Math.min(86, Math.max(14, p[0] / W * 100)) + "%"; tip.style.top = "calc(" + (p[1] / H * 100) + "% - 12px)";
      tip.querySelector("b").textContent = p[3] + (p[3] === 1 ? " place" : " places"); tip.querySelector("span").textContent = p[2];
      c.classList.add("scrub"); if (k !== last && navigator.vibrate) navigator.vibrate(4); last = k;
    }
    function hide() { c.classList.remove("scrub"); last = -1; }
    svg.addEventListener("pointerdown", function (e) { try { svg.setPointerCapture(e.pointerId); } catch (x) {} show(e.clientX); });
    svg.addEventListener("pointermove", function (e) { if (e.pointerType === "mouse" || e.buttons) show(e.clientX); });
    ["pointerup", "pointerleave", "pointercancel"].forEach(function (t) { svg.addEventListener(t, hide); });
  });
  // 6. sheets
  var dim = $(".dim");
  function closeSheets() { $$(".sheet.on").forEach(function (s) { s.classList.remove("on"); }); document.body.classList.remove("sheet-on"); }
  function openSheet(id) { closeSheets(); var s = $("#" + id); if (!s) return; s.classList.add("on"); document.body.classList.add("sheet-on"); }
  if (dim) dim.addEventListener("click", closeSheets);
  $$("[data-close]").forEach(function (b) { b.addEventListener("click", closeSheets); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeSheets(); });
  $$("[data-sheet]").forEach(function (b) { b.addEventListener("click", function (e) { e.preventDefault(); openSheet(b.getAttribute("data-sheet")); }); });
  // 7. approve and skip, bound to the exact words shown
  function itemOf(el) { return el.closest("[data-ref]"); }
  function cardFor(ref, h) {
    if (!SID) return Promise.resolve(null);
    return fetch("/api/app/subjects/" + encodeURIComponent(SID) + "/approvals", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : { items: [] }; })
      .then(function (j) { var c = (j.items || []).filter(function (x) { return x.ref_id === ref && x.payload_hash === h; })[0]; return c ? c.id : null; }).catch(function () { return null; });
  }
  function approve(it, line) {
    var ref = it.getAttribute("data-ref"), card = it.getAttribute("data-card"), hash = it.getAttribute("data-hash"), chash = it.getAttribute("data-chash");
    var step = Promise.resolve({ h: hash, edited: false });
    if (line != null) {
      var k = it.getAttribute("data-key"), text = it.getAttribute("data-text"), ph = it.getAttribute("data-ph");
      step = post("/api/pitches/" + encodeURIComponent(ref) + "/edit", { parts: [{ key: k, text: text.split(ph).join(line) }] }).then(function (v) { return { h: v.body_hash, edited: true }; });
    }
    return step.then(function (s) {
      var cid = s.edited ? cardFor(ref, s.h) : Promise.resolve(card || null);
      return cid.then(function (c) {
        if (c) return post("/api/app/approvals/" + encodeURIComponent(c) + "/decide", { decision: "approved", shown_hash: s.edited ? s.h : (chash || s.h) }).then(function (x) { if (x.state !== "approved") throw new Error("not_approved"); });
        if (!ref || !s.h) throw new Error("not_found");
        return post("/api/pitches/" + encodeURIComponent(ref) + "/approve", { body_hash: s.h }).then(function (x) { if (x.status !== "approved") throw new Error("not_approved"); });
      });
    });
  }
  function skip(it, reason) {
    var ref = it.getAttribute("data-ref"), card = it.getAttribute("data-card"), chash = it.getAttribute("data-chash");
    if (card) return post("/api/app/approvals/" + encodeURIComponent(card) + "/decide", { decision: "rejected", shown_hash: chash, reason: reason });
    return post("/api/pitches/" + encodeURIComponent(ref) + "/reject", { reason: reason });
  }
  function gone(it, m) { it.style.opacity = "0"; toast(m); setTimeout(function () { location.reload(); }, 1400); }
  var skipping = null;
  function askSkip(it) { skipping = it; var n = $("#skip-name"); if (n) n.textContent = it.getAttribute("data-place") || "this"; openSheet("skip"); }
  $$("[data-reason]").forEach(function (b) {
    b.addEventListener("click", function () {
      var it = skipping; if (!it) return; var r = b.getAttribute("data-reason"); closeSheets();
      skip(it, r).then(function () { gone(it, "Skipped. It will not come back."); }, function (e) { toast(why(e)); });
    });
  });
  $$("[data-skip]").forEach(function (b) { b.addEventListener("click", function () { askSkip(itemOf(b)); }); });
  function doApprove(it, b) {
    var f = it.querySelector(".inp"), msg = it.querySelector(".msg"), line = null;
    if (f) { line = String(f.value || "").trim(); if (!line) { if (msg) msg.textContent = "Write your line first. It goes in exactly as you write it."; f.focus(); return; } }
    if (b) b.setAttribute("aria-disabled", "true"); if (msg) msg.textContent = "";
    approve(it, line).then(function () { gone(it, "Approved. It goes out when live submissions start."); },
      function (e) { if (b) b.removeAttribute("aria-disabled"); var m = why(e); if (msg) msg.textContent = m; else toast(m); });
  }
  $$("[data-approve]").forEach(function (b) { b.addEventListener("click", function () { doApprove(itemOf(b), b); }); });
  // 8. the pass: drag sideways; left skips with a reason, right approves only when nothing is missing (else it asks for the line)
  $$(".pass").forEach(function (p) {
    var x0 = null, yA = null, dx = 0, lock = null;
    p.addEventListener("pointerdown", function (e) { if (e.target.closest("button,a,textarea,input")) return; x0 = e.clientX; yA = e.clientY; dx = 0; lock = null; p.style.transition = "none"; });
    addEventListener("pointermove", function (e) {
      if (x0 === null) return; var mx = e.clientX - x0, my = e.clientY - yA;
      if (lock === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) lock = Math.abs(mx) > Math.abs(my) ? "x" : "y";
      if (lock !== "x") return; dx = mx; p.style.transform = "translateX(" + Math.max(-140, Math.min(140, dx * 0.9)) + "px)";
    });
    addEventListener("pointerup", function () {
      if (x0 === null) return; p.style.transition = ""; p.style.transform = "";
      if (lock === "x" && dx > 90) { var f = p.querySelector(".inp"); if (p.getAttribute("data-gaps") === "0" && p.querySelector("[data-approve]")) doApprove(p, p.querySelector("[data-approve]")); else if (f) { f.focus(); toast("Add your line first"); } else location.href = "/app/review"; }
      if (lock === "x" && dx < -90) askSkip(p);
      x0 = null;
    });
  });
})();
