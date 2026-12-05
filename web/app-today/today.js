// PRmonster native Today (plan 39 A3). Large title collapse, pull to refresh, swipe rows, the inline item, skip with a
// reason, the More sheet, times in the viewer's own zone. Every write goes to an existing endpoint and binds to the
// exact words shown (hash): POST /api/app/approvals/:id/decide, /api/pitches/:id/edit, /approve, /reject. Nothing sends.
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var nav = $("#nav"), lt = $("#lt"), ptr = $("#ptr"), SID = document.body.getAttribute("data-subject") || "";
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
  // 1. large title collapses into the nav bar once it scrolls under it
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
    var full = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
    var key = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" });
    var today = key.format(new Date()), tomorrow = key.format(new Date(Date.now() + 864e5));
    $$("[data-at]").forEach(function (el) {
      var d = new Date(el.getAttribute("data-at")); if (isNaN(d)) return; var f = el.getAttribute("data-fmt"), k = key.format(d);
      if (f === "hm") el.textContent = hm.format(d);
      else if (f === "date") el.textContent = full.format(d).replace(",", "");
      else if (f === "when") el.textContent = k === today ? hm.format(d) : dm.format(d);
      else if (f === "next") { var w = k === today ? "today" : k === tomorrow ? "tomorrow" : dm.format(d); var t = w + " " + hm.format(d); el.textContent = el.getAttribute("data-cap") ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
    });
  } catch (e) {}
  // 4. sheets
  var dim = $(".dim");
  function closeSheets() { $$(".sheet.on").forEach(function (s) { s.classList.remove("on"); }); document.body.classList.remove("sheet-on"); }
  function openSheet(id) { closeSheets(); var s = $("#" + id); if (!s) return; s.classList.add("on"); document.body.classList.add("sheet-on"); }
  if (dim) dim.addEventListener("click", closeSheets);
  $$("[data-close]").forEach(function (b) { b.addEventListener("click", closeSheets); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeSheets(); });
  $$("[data-sheet]").forEach(function (b) { b.addEventListener("click", function (e) { e.preventDefault(); openSheet(b.getAttribute("data-sheet")); }); });
  // 5. approve and skip, bound to the exact words shown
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
      var key = it.getAttribute("data-key"), text = it.getAttribute("data-text"), ph = it.getAttribute("data-ph");
      step = post("/api/pitches/" + encodeURIComponent(ref) + "/edit", { parts: [{ key: key, text: text.split(ph).join(line) }] }).then(function (v) { return { h: v.body_hash, edited: true }; });
    }
    return step.then(function (s) {
      // Unedited words use the card the page was given; edited words got a new card (the old one went stale).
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
  function gone(it, m) { it.style.transition = "opacity .25s"; it.style.opacity = "0"; toast(m); setTimeout(function () { location.reload(); }, 1400); }
  var skipping = null;
  function askSkip(it) { skipping = it; var n = $("#skip-name"); if (n) n.textContent = it.getAttribute("data-place") || "this"; openSheet("skip"); }
  $$("[data-reason]").forEach(function (b) {
    b.addEventListener("click", function () {
      var it = skipping; if (!it) return; var r = b.getAttribute("data-reason"); closeSheets();
      skip(it, r).then(function () { gone(it, "Skipped. It will not come back."); }, function (e) { toast(why(e)); });
    });
  });
  $$("[data-skip]").forEach(function (b) { b.addEventListener("click", function () { askSkip(itemOf(b)); }); });
  $$("[data-approve]").forEach(function (b) {
    b.addEventListener("click", function () {
      var it = itemOf(b), f = it.querySelector(".inp"), msg = it.querySelector(".msg"), line = null;
      if (f) { line = String(f.value || "").trim(); if (!line) { if (msg) msg.textContent = "Write your line first. It goes in exactly as you write it."; f.focus(); return; } }
      b.setAttribute("aria-disabled", "true"); if (msg) msg.textContent = "";
      approve(it, line).then(function () { gone(it, "Approved. It goes out when live submissions start."); },
        function (e) { b.removeAttribute("aria-disabled"); var m = why(e); if (msg) msg.textContent = m; else toast(m); });
    });
  });
  // 6. swipe rows: right approves (only when nothing is missing, else it opens the item), left skips with a reason
  $$(".sw").forEach(function (sw) {
    var row = sw.querySelector(".row"), x0 = null, yA = null, dx = 0, lock = null;
    sw.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; yA = e.touches[0].clientY; dx = 0; lock = null; row.style.transition = "none"; }, { passive: true });
    sw.addEventListener("touchmove", function (e) {
      if (x0 === null) return; var mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - yA;
      if (lock === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) lock = Math.abs(mx) > Math.abs(my) ? "x" : "y";
      if (lock !== "x") return; dx = mx; row.style.transform = "translateX(" + Math.max(-120, Math.min(120, dx)) + "px)";
    }, { passive: true });
    sw.addEventListener("touchend", function () {
      row.style.transition = ""; row.style.transform = "";
      if (lock === "x" && dx > 80) { if (sw.getAttribute("data-gaps") === "0" && sw.getAttribute("data-card")) approve(sw).then(function () { gone(sw, "Approved. It goes out when live submissions start."); }, function (e) { toast(why(e)); }); else location.href = row.getAttribute("href") || "/app/review"; }
      if (lock === "x" && dx < -80) askSkip(sw);
      x0 = null;
    });
    row.addEventListener("click", function (e) { if (lock === "x") e.preventDefault(); });
  });
})();
