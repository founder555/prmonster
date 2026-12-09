/* PRmonster shared UI helpers. No idle motion: everything here runs on input or when data lands. */
(function () {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var PM = (window.PM = { reduce: reduce });
  PM.esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  PM.$ = function (s, r) { return (r || document).querySelector(s); };
  PM.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  PM.host = function (u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
  PM.safeUrl = function (u) { try { var x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.href : ""; } catch (e) { return ""; } };

  /* Counters ease toward their new value (expo-out); reduced motion jumps straight there. */
  PM.count = function (el, to) {
    if (!el) return; to = Math.max(0, Math.round(+to || 0));
    var from = +el.getAttribute("data-v") || 0; if (from === to && el.textContent !== "") return;
    el.setAttribute("data-v", to);
    if (reduce || from === to) { el.textContent = String(to); return; }
    var t0 = performance.now(), dur = Math.min(1400, 500 + Math.abs(to - from) * 90);
    (function step(t) { var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(2, -10 * p);
      el.textContent = String(Math.round(from + (to - from) * (p === 1 ? 1 : e))); if (p < 1) requestAnimationFrame(step); })(t0);
  };

  var toastEl;
  PM.toast = function (msg) {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "toast"; toastEl.setAttribute("role", "status"); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add("is-on"); clearTimeout(toastEl._t);
    toastEl._t = setTimeout(function () { toastEl.classList.remove("is-on"); }, 3200);
  };

  /* Modal sheet with scrim, Escape, focus return and a simple focus trap. */
  var lastFocus = null;
  PM.openModal = function (id) {
    var m = document.getElementById(id), s = document.getElementById(id + "-scrim"); if (!m) return;
    lastFocus = document.activeElement; m.hidden = false; if (s) s.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { m.classList.add("is-open"); if (s) s.classList.add("is-open"); }); });
    document.documentElement.style.overflow = "hidden";
    setTimeout(function () { if (!m.hasAttribute("tabindex")) m.setAttribute("tabindex", "-1"); m.focus({ preventScroll: true }); }, 60);
    m._key = function (e) {
      if (e.key === "Escape") PM.closeModal(id);
      if (e.key === "Tab") { var f = PM.$$("a[href], button:not([disabled]), input", m).filter(function (x) { return x.offsetParent; }); if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }
    };
    document.addEventListener("keydown", m._key);
  };
  PM.closeModal = function (id) {
    var m = document.getElementById(id), s = document.getElementById(id + "-scrim"); if (!m) return;
    m.classList.remove("is-open"); if (s) s.classList.remove("is-open");
    document.removeEventListener("keydown", m._key); document.documentElement.style.overflow = "";
    setTimeout(function () { m.hidden = true; if (s) s.hidden = true; }, reduce ? 0 : 520);
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  };

  /* Reveal-on-scroll for sections that arrive with results. */
  var io = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
  }, { rootMargin: "0px 0px -8% 0px" }) : null;
  PM.rise = function (root) { PM.$$(".rise:not(.is-in)", root).forEach(function (el) { if (io && !reduce) io.observe(el); else el.classList.add("is-in"); }); };

  /* Header hairline appears once the page scrolls. */
  document.addEventListener("DOMContentLoaded", function () {
    var nav = document.querySelector(".u-nav"); if (!nav) return;
    var on = function () { nav.classList.toggle("is-stuck", window.scrollY > 8); }; on();
    window.addEventListener("scroll", on, { passive: true });
  });

  PM.lockIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  PM.check = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
  PM.arrowOut = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg>';
})();

/* Paywall sheet "Hire your PR firm" (markup is the shared paywall partial). With billing on (GET /api/billing/me says enabled)
   the plan buttons open Stripe Checkout (or, on a live plan, Stripe's plan switch) through POST /api/billing/change-plan; signed out, the one-tap email link comes first and
   checkout resumes on /account after it (localStorage pm_buy_sheet, 1 h). Billing off: buttons record a waitlist intent as before. */
(function () {
  var PM = window.PM, $ = PM.$, $$ = PM.$$, ctx = { scanId: null, me: null }, wired = false, BILL = null;
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, NAME = { starter: "Starter", pro: "Pro" }, KEY = "pm_buy_sheet";
  function billOn() { return !!(BILL && BILL.enabled); }
  /* The partial ships the Checkout copy; billing off puts the waitlist copy back. */
  function paint() {
    if (billOn()) return;
    var s = $("#pay [data-plan=starter]"), p = $("#pay [data-plan=pro]");
    if (s) s.innerHTML = "Reserve Starter"; if (p) p.innerHTML = 'Reserve Pro <span class="arr">→</span>';
    var t = $("#pay .pay__terms"); if (t) t.textContent = "Paid plans open soon and reserving is free. No guaranteed coverage. Nothing goes out without your approval. Cancel anytime.";
    var e = $("#pay-em"); if (e) e.placeholder = "Your email for the invite";
  }
  function msg(cls, html) { var m = $("#pay-m"); m.className = "field-msg" + (cls ? " " + cls : ""); m.innerHTML = html; }
  function checkout(plan, b, label) {
    b.disabled = true; b.innerHTML = '<span class="spinner"></span>Opening checkout';
    return fetch("/api/billing/change-plan", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan: plan, scan_id: ctx.scanId }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j }; }); })
      .then(function (x) {
        if (x.s === 200 && x.j.url) { location.href = x.j.url; return; }
        b.disabled = false; b.innerHTML = label;
        if (x.s === 401) { ctx.me = null; $("#pay-email").hidden = false; msg("is-err", "Sign in first, so we know where to reach you."); $("#pay-em").focus(); return; }
        if (x.s === 409) { msg("", 'You are already on this plan. <a class="link" href="/account">Manage billing</a>'); return; }
        msg("is-err", "That did not go through. Try again.");
      }).catch(function () { b.disabled = false; b.innerHTML = label; msg("is-err", "We could not reach PRmonster. Try again."); });
  }
  function signIn(plan, b, label) {
    var em = $("#pay-em").value.trim();
    if (!EMAIL.test(em)) { $("#pay-email").hidden = false; msg("is-err", "Add your email to sign in. We send a one-tap link."); $("#pay-em").focus(); return; }
    try { localStorage.setItem(KEY, JSON.stringify({ plan: plan, scan_id: ctx.scanId, at: Date.now() })); } catch (e) {}
    b.disabled = true; b.innerHTML = '<span class="spinner"></span>Sending';
    fetch("/api/auth/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: em }) })
      .then(function (r) { b.disabled = false; b.innerHTML = label;
        if (r.ok) msg("", "Check your inbox. The link signs you in, then checkout opens.");
        else msg("is-err", r.status === 429 ? "Too many emails right now. Try again in a few minutes." : "We could not send the email. Try again."); })
      .catch(function () { b.disabled = false; b.innerHTML = label; msg("is-err", "We could not reach PRmonster. Try again."); });
  }
  function waitlist(plan, b, label) {
    var em = ctx.me ? null : $("#pay-em").value.trim();
    if (!ctx.me && !EMAIL.test(em || "")) { $("#pay-email").hidden = false; msg("is-err", "Add your email so we can open your firm for you."); $("#pay-em").focus(); return; }
    b.disabled = true; b.innerHTML = '<span class="spinner"></span>Saving your place…';
    fetch("/api/waitlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan: plan, email: em, scan_id: ctx.scanId }) })
      .then(function (r) {
        if (!r.ok) throw r.status;
        $("#pay-body").innerHTML = '<div class="pay__done"><div class="obj"><img src="/a/obj-verified-hd.webp" alt=""></div><p class="eyebrow" style="justify-content:center"><span class="dot"></span>' + NAME[plan] + " reserved</p>" +
          '<h2 class="h2">You\u2019re on the list<span class="k">.</span></h2><p class="lede" style="margin:20px auto 0">We\u2019ll open your firm shortly.' + (ctx.scanId ? " Your brief stays saved and ready." : "") + "</p>" +
          '<p style="margin-top:32px"><button class="btn btn--ink" type="button" data-close>' + (ctx.scanId ? "Back to my brief" : "Done") + "</button></p></div>";
        $$("#pay-body [data-close]").forEach(function (x) { x.addEventListener("click", function () { PM.closeModal("pay"); }); });
      }).catch(function (s) { b.disabled = false; b.innerHTML = label; msg("is-err", s === 429 ? "One moment. Try again in a minute." : "We could not save that. Try again."); });
  }
  PM.openPay = function (why) {
    var l = $("#pay-lede"); if (!l) return;
    l.textContent = why === "send" ? "Sending runs when you hire your firm. It places your work, follows up and proves what lands. You approve each one with a tap."
      : "Every week it finds where you belong, prepares listings, applications and stories in your words, and proves what lands.";
    $("#pay-email").hidden = !!ctx.me; PM.openModal("pay");
  };
  PM.initPay = function (o) {
    ctx.scanId = o.scanId || null; ctx.me = o.me || null; if (wired || !$("#pay")) return; wired = true;
    $$("[data-pay]").forEach(function (b) { if (!b.closest("#reveal")) b.addEventListener("click", function () { PM.openPay(b.getAttribute("data-why")); }); });
    $$("#pay [data-close], #pay-scrim").forEach(function (b) { b.addEventListener("click", function () { PM.closeModal("pay"); }); });
    $$("#pay [data-plan]").forEach(function (b) {
      b.addEventListener("click", function () {
        var plan = b.getAttribute("data-plan") === "pro" ? "pro" : "starter", label = b.innerHTML;
        if (!billOn()) return waitlist(plan, b, label);
        if (!ctx.me) return signIn(plan, b, label);
        checkout(plan, b, label);
      });
    });
    fetch("/api/billing/me", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      BILL = j || { enabled: false }; paint(); if (!billOn() || !j.signed_in) return;
      var pb = null; try { pb = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
      if (!pb || Date.now() - pb.at > 3600e3) return; try { localStorage.removeItem(KEY); } catch (e) {}
      if (j.active) return;
      if (pb.scan_id) ctx.scanId = ctx.scanId || pb.scan_id;
      var b = $("#pay [data-plan=" + (pb.plan === "pro" ? "pro" : "starter") + "]"); if (!b) return;
      PM.openPay(); msg("", "Signed in. Opening checkout."); checkout(pb.plan === "pro" ? "pro" : "starter", b, b.innerHTML);
    }).catch(function () { BILL = { enabled: false }; paint(); });
  };
})();
