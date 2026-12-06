/**
 * The Today kit (lab/today-impact 89141da, approved 2026-12-06; flat pass section 0a). Hand-built components as pure HTML
 * strings: one icon set (24 grid, 1.75 stroke), real favicons with a neutral single-colour glyph when a site has none (never a
 * letter), the climb chart (monotone cubic, never overshoots a real value), sparklines, the segmented AI ring, the authority
 * gauge, the authority beeswarm, the Placement Proof track. Flat only: no shadow, no gradient, no pulse, no edge strip.
 */
export const E = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export const IC: Record<string, string> = {
  listing: '<rect x="4.5" y="4" width="15" height="16" rx="3.5"/><path d="M8.5 9h7M8.5 12.5h7M8.5 16h4"/>',
  showcase: '<path d="M12 3.6c2.9 1.7 4.4 4.8 4.1 8.9l-2.3 3H10.2l-2.3-3C7.6 8.4 9.1 5.3 12 3.6z"/><circle cx="12" cy="9.6" r="1.7"/><path d="M10 18.2l2 2.3 2-2.3"/>',
  award: '<circle cx="12" cy="9.5" r="5.5"/><circle cx="12" cy="9.5" r="2.2"/><path d="M8.6 13.8L7.4 20.5l4.6-2.2 4.6 2.2-1.2-6.7"/>',
  podcast: '<rect x="9" y="3.5" width="6" height="10.5" rx="3"/><path d="M5.8 11.5a6.2 6.2 0 0 0 12.4 0M12 17.7v2.8M9 20.5h6"/>',
  article: '<path d="M4.5 5.5h11v13a1.5 1.5 0 0 0 1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M15.5 9h3.5v9.5a1.5 1.5 0 0 1-3 0M8 9h4.5M8 12.5h4.5M8 16h3"/>',
  data: '<path d="M4 20h16"/><rect x="5.5" y="11.5" width="3.2" height="5.5" rx="1"/><rect x="10.4" y="6.5" width="3.2" height="10.5" rx="1"/><rect x="15.3" y="9.5" width="3.2" height="7.5" rx="1"/>',
  wire: '<circle cx="12" cy="12" r="1.9"/><path d="M8.6 8.6a4.8 4.8 0 0 0 0 6.8M15.4 8.6a4.8 4.8 0 0 1 0 6.8M5.8 5.8a8.8 8.8 0 0 0 0 12.4M18.2 5.8a8.8 8.8 0 0 1 0 12.4"/>',
  profile: '<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="11" r="2.2"/><path d="M5.9 16.2c.6-1.5 1.7-2.3 3.1-2.3s2.5.8 3.1 2.3M14.5 10h3M14.5 13.5h2"/>',
  press: '<path d="M12 3.2l5.8 6.6L12 20.8 6.2 9.8z"/><circle cx="12" cy="11.4" r="1.7"/><path d="M12 3.2v6.5"/>',
  link: '<path d="M10.2 13.8a3.9 3.9 0 0 0 5.5 0l2.7-2.7a3.9 3.9 0 0 0-5.5-5.5l-1.1 1.1"/><path d="M13.8 10.2a3.9 3.9 0 0 0-5.5 0l-2.7 2.7a3.9 3.9 0 0 0 5.5 5.5l1.1-1.1"/>',
  mention: '<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5h-7.2L7.5 20.3V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z"/><path d="M8 10h8M8 13h5"/>',
  ai: '<path d="M11 4l1.8 4.9 4.9 1.8-4.9 1.8L11 17.4l-1.8-4.9-4.9-1.8 4.9-1.8z"/><path d="M18 15.5v4.2M15.9 17.6h4.2"/>',
  authority: '<path d="M12 3.5l7 2.7v5.3c0 4.2-2.9 7.8-7 9-4.1-1.2-7-4.8-7-9V6.2z"/><path d="M8.9 12.1l2.2 2.2 4.1-4.3"/>',
  featured: '<path d="M12 4.2l2.3 4.7 5.2.8-3.8 3.6.9 5.2L12 16l-4.6 2.5.9-5.2-3.8-3.6 5.2-.8z"/>',
  score: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  key: '<circle cx="8.2" cy="15.3" r="3.8"/><path d="M11 12.5l7.5-7.5M15.8 7.7l2.4 2.4M13.7 9.8l1.8 1.8"/>',
  question: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .9-1 1.5v.5M12 16.9v.2"/>',
  ext: '<path d="M9 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19h11a1.5 1.5 0 0 0 1.5-1.5V15M13.5 5H19v5.5M19 5l-8 8"/>',
  arrow: '<path d="M7 17L17 7M9 7h8v8"/>', chev: '<path d="M9.5 6l6 6-6 6"/>', check: '<path d="M5.5 12.5l4.2 4.2L18.5 8"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  repeat: '<path d="M17 4.5l2.5 2.5L17 9.5"/><path d="M19.5 7H9a4.5 4.5 0 0 0-4.5 4.5M7 19.5L4.5 17 7 14.5"/><path d="M4.5 17H15a4.5 4.5 0 0 0 4.5-4.5"/>',
  down: '<path d="M7 10l5 5 5-5"/>', pull: '<path d="M12 5v13M6.5 12.5L12 18l5.5-5.5"/>', skip: '<path d="M14.5 6l-6 6 6 6"/>',
  store: '<path d="M4.5 9.5V19a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1V9.5M3.5 9.5l1.6-5h13.8l1.6 5zM10 20v-5h4v5"/>',
  building: '<path d="M5 20.5V5a1.5 1.5 0 0 1 1.5-1.5h7A1.5 1.5 0 0 1 15 5v15.5M15 9.5h3a1.5 1.5 0 0 1 1.5 1.5v9.5M3.5 20.5h17M8.5 7.5h3M8.5 11h3M8.5 14.5h3"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  review: '<circle cx="12" cy="12" r="9"/><path d="M8 12.2l2.7 2.7L16.2 9.4"/>',
  out: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>', results: '<path d="M4 20h16M7 16v-4M12 16V8M17 16v-7"/>',
  brief: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
  needs: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.9-3.6 3.7-5.5 7-5.5s6.1 1.9 7 5.5"/>',
  account: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M3.5 9.5h17M7 14.5h4"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
};
export const ic = (name: string, cls = "ic") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${IC[name] ?? ""}</svg>`;

export const favSrc = (d: string) => `/api/fav?sz=64&amp;domain=${encodeURIComponent(d)}`;
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
/** A site's real favicon (through /api/fav, which answers 404 when the site has none; today.js then shows the glyph), else
 * one neutral single-colour glyph. Never a letter. */
export function fav(dom: string | null | undefined, cls = "fvb", glyph = "building"): string {
  const d = String(dom ?? "").trim().toLowerCase();
  if (!d || !DOMAIN.test(d)) return `<span class="${cls} gen" aria-hidden="true">${ic(glyph)}</span>`;
  return `<span class="${cls}" aria-hidden="true">${ic(glyph, "ic g")}<img src="${favSrc(d)}" alt="" loading="lazy" width="22" height="22"></span>`;
}
export function stack(doms: string[], total: number, n = 4): string {
  const pick = [...new Set(doms.filter((d) => DOMAIN.test(String(d))))].slice(0, n); const more = total - pick.length;
  if (!pick.length && more <= 0) return "";
  return `<span class="stack" aria-hidden="true">${pick.map((d) => fav(d, "fc")).join("")}${more > 0 ? `<span class="fc more">+${more}</span>` : ""}</span>`;
}

/** Monotone cubic (Fritsch-Carlson): a soft curve that never overshoots the real values. */
export function smooth(pts: [number, number][]): string {
  const n = pts.length; const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  const f = (v: number) => v.toFixed(1);
  if (n < 3) return "M" + pts.map(([x, y]) => `${f(x)},${f(y)}`).join(" L");
  const dx = xs.slice(1).map((x, i) => x - xs[i]); const sl = dx.map((d, i) => (ys[i + 1] - ys[i]) / d);
  const m = [sl[0], ...sl.slice(1).map((s, i) => (sl[i] * s <= 0 ? 0 : (sl[i] + s) / 2)), sl[sl.length - 1]];
  for (let i = 0; i < n - 1; i++) {
    if (sl[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / sl[i], b = m[i + 1] / sl[i], t = a * a + b * b;
    if (t > 9) { const k = 3 / Math.sqrt(t); m[i] = k * a * sl[i]; m[i + 1] = k * b * sl[i]; }
  }
  let d = `M${f(xs[0])},${f(ys[0])}`;
  for (let i = 0; i < n - 1; i++) { const h = dx[i] / 3; d += ` C${f(xs[i] + h)},${f(ys[i] + m[i] * h)} ${f(xs[i + 1] - h)},${f(ys[i + 1] - m[i + 1] * h)} ${f(xs[i + 1])},${f(ys[i + 1])}`; }
  return d;
}
export function spark(vals: number[], w = 76, h = 30): string {
  const lo = Math.min(...vals), hi = Math.max(...vals), rng = hi - lo || 1;
  const pts = vals.map((v, i) => [(i * w) / (vals.length - 1), h - 5 - ((v - lo) / rng) * (h - 10)] as [number, number]);
  const [x, y] = pts[pts.length - 1];
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true" data-anim><path class="sl" d="${smooth(pts)}" pathLength="1"/><circle class="se" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6"/></svg>`;
}

/** Places that feature you, week by week (white on the red hero), the first-scan baseline dashed, up to two milestone pins,
 * a static end point and a scrub cursor (today.js) that reads each week. */
export function heroChart(s: { labels: string[]; values: number[]; base: number; marks: [number, string][] }, W: number): string {
  const H = 172, L = 6, R = 34, T = 48, B = 24;
  const vals = s.values; const n = vals.length - 1; const hi = Math.max(1, ...vals) * 1.06;
  const X = (i: number) => L + (i * (W - L - R)) / n; const Y = (v: number) => T + (H - T - B) * (1 - v / hi);
  const pts = vals.map((v, i) => [X(i), Y(v)] as [number, number]); const line = smooth(pts);
  const tips = pts.map(([x, y], i) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10, s.labels[i], vals[i]]);
  const f = (v: number) => v.toFixed(1);
  let o = `<div class="chart" data-pts="${E(JSON.stringify(tips))}" data-w="${W}" data-h="${H}"><svg class="hc" viewBox="0 0 ${W} ${H}" role="img" aria-label="Places that feature you, week by week, from ${s.base} to ${vals[n]}" data-anim>`;
  for (const k of [1, 2, 3]) { const yy = T + ((H - T - B) * k) / 4; o += `<line x1="${L}" x2="${W - R}" y1="${f(yy)}" y2="${f(yy)}" class="grid"/>`; }
  o += `<line x1="${L}" x2="${W - R}" y1="${f(Y(0))}" y2="${f(Y(0))}" class="axis"/><line x1="${L}" x2="${W - R}" y1="${f(Y(s.base))}" y2="${f(Y(s.base))}" class="basel"/>`;
  o += `<text x="${f(W - R + 8)}" y="${f(Y(s.base) + 4)}" class="bv">${s.base}</text>`;
  o += `<path class="ha" d="${line} L${f(X(n))},${f(Y(0))} L${f(X(0))},${f(Y(0))} Z" fill="#fff" fill-opacity=".12"/><path class="hl" d="${line}" pathLength="1"/>`;
  for (const [i, label] of s.marks) {
    const [x, y] = pts[i]; const pw = label.length * 6.1 + 16; const px = Math.min(Math.max(x - pw / 2, L), W - R - pw);
    o += `<g class="pin" style="--d:${(0.5 + i * 0.09).toFixed(2)}s"><line x1="${f(x)}" x2="${f(x)}" y1="28" y2="${f(y - 7)}" class="pinl"/><rect x="${f(px)}" y="6" width="${f(pw)}" height="22" rx="11" class="pinb"/>` +
      `<text x="${f(px + 8)}" y="21" class="pint">${E(label)}</text><circle cx="${f(x)}" cy="${f(y)}" r="4" class="pinp"/></g>`;
  }
  const [x, y] = pts[n];
  o += `<circle cx="${f(x)}" cy="${f(y)}" r="5" class="endp"/><text x="${f(x + 10)}" y="${f(y + 5)}" class="ev">${vals[n]}</text>`;
  o += `<text x="${L}" y="${H - 4}" class="xl">${E(s.labels[0].replace(/^First scan, /, ""))}</text><text x="${W - R}" y="${H - 4}" class="xl" text-anchor="end">Today</text>`;
  o += `<g class="cur"><line x1="0" x2="0" y1="${T - 6}" y2="${f(Y(0))}"/><circle cx="0" cy="0" r="5.5"/></g><rect class="hit" x="0" y="0" width="${W}" height="${H}"/></svg>`;
  return o + `<div class="tip" role="status"><b></b><span></span></div></div>`;
}

/** lib/proof.ts PROOF_OFFSETS inside the plan's watch, on a square-root scale. */
export function proofTrack(W: number, offs: number[], watch: number): string {
  const H = 58, L = 8, R = 10; const X = (d: number) => L + Math.sqrt(d / watch) * (W - L - R); const f = (v: number) => v.toFixed(1);
  let s = `<svg class="pt" viewBox="0 0 ${W} ${H}" role="img" aria-label="${offs.length} check days after an item goes out, day 0 to day ${watch}" data-anim>` +
    `<line x1="${f(X(0))}" x2="${f(X(watch))}" y1="20" y2="20" class="ptl"/><line x1="${f(X(0))}" x2="${f(X(watch))}" y1="20" y2="20" class="ptf" pathLength="1"/>`;
  offs.forEach((d, k) => { s += `<circle cx="${f(X(d))}" cy="20" r="${d === 0 || d === watch ? 5 : 3.6}" class="ptd${d === 0 ? " p0" : ""}" style="--i:${k}"/>`; });
  const ticks: [number, string][] = [[0, "Day 0"], [3, "Day 3"], [14, "Day 14"], [30, "Day 30"], [watch, `Day ${watch}`]];
  for (const [d, lab] of ticks.filter(([d], i, a) => d <= watch && a.findIndex((x) => x[0] === d) === i)) s += `<text x="${f(X(d))}" y="48" text-anchor="${d === 0 ? "start" : d === watch ? "end" : "middle"}">${lab}</text>`;
  return s + "</svg>";
}

/** One arc per AI answer of the newest run: cited, named, misread, not yet. */
export function segRing(segs: string[], size = 100, sw = 10): string {
  const N = Math.max(1, segs.length); const r = (size - sw) / 2; const c = size / 2; const gap = N > 10 ? 5.5 : 9;
  const P = (a: number) => [c + r * Math.cos((a * Math.PI) / 180), c + r * Math.sin((a * Math.PI) / 180)];
  let o = `<svg class="ring" viewBox="0 0 ${size} ${size}" aria-hidden="true" data-anim>`;
  segs.forEach((cls, i) => {
    const a0 = -90 + (i * 360) / N + gap / 2, a1 = -90 + ((i + 1) * 360) / N - gap / 2; const [x0, y0] = P(a0), [x1, y1] = P(a1);
    o += `<path class="sg ${cls}" style="--i:${i}" d="M${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}" stroke-width="${sw}"/>`;
  });
  return o + "</svg>";
}
/** 270 degree gauge (0 to max), with a tick where the value stood at the first scan. */
export function gauge(value: number, max: number, base: number | null, ink = false, size = 100, sw = 10): string {
  const r = (size - sw) / 2, c = size / 2; const P = (a: number, rr = r) => [c + rr * Math.cos((a * Math.PI) / 180), c + rr * Math.sin((a * Math.PI) / 180)];
  const [x0, y0] = P(135), [x1, y1] = P(45); const d = `M${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 1 1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
  let s = `<svg class="gauge" viewBox="0 0 ${size} ${size}" aria-hidden="true" data-anim><path d="${d}" class="gt" stroke-width="${sw}"/>` +
    `<path d="${d}" class="gv${ink ? " ink" : ""}" pathLength="100" stroke-width="${sw}" style="--p:${Math.max(0, Math.min(100, (value / max) * 100)).toFixed(1)}"/>`;
  if (base != null) { const a = 135 + (270 * base) / max; const [bx0, by0] = P(a, r - sw / 2 - 3), [bx1, by1] = P(a, r + sw / 2 + 3);
    s += `<line x1="${bx0.toFixed(2)}" y1="${by0.toFixed(2)}" x2="${bx1.toFixed(2)}" y2="${by1.toFixed(2)}" class="gb"/>`; }
  return s + "</svg>";
}
export const num = (v: number, dec = 0) => `<span class="num" data-count="${v}" data-dec="${dec}">${v.toFixed(dec)}</span>`;
export const pill = (t: string, cls = "") => `<span class="pill ${cls}">${E(t)}</span>`;

/** Each place that featured you, placed by its Open PageRank on a 0 to 10 line; lanes stop overlaps. */
export function swarm(rows: [string, number][], top: string, med: number): string {
  const lanes: number[] = []; let o = "";
  for (const [dom, sc] of [...rows].sort((a, b) => a[1] - b[1])) {
    let li = lanes.findIndex((last) => sc - last >= 0.78); if (li < 0) { lanes.push(sc); li = lanes.length - 1; } else lanes[li] = sc;
    o += `<span class="sw-i${dom === top ? " top" : ""}" style="--x:${(sc / 10).toFixed(3)};--l:${li}" title="${E(dom)} ${sc}">${fav(dom, "fc")}</span>`;
  }
  return `<span class="swarm" style="--lanes:${lanes.length}" aria-hidden="true"><span class="sw-axis"></span><span class="sw-med" style="--x:${(med / 10).toFixed(3)}"><b>Median ${med}</b></span>${o}` +
    `<span class="sw-t t0" style="--x:0">0</span><span class="sw-t" style="--x:.5">5</span><span class="sw-t t1" style="--x:1">10</span></span>`;
}
export const cal = (top: string, big: string | null, icon: string | null = null) => `<span class="cal"><span class="ct">${E(top)}</span>${icon ? ic(icon) : `<b>${E(big ?? "")}</b>`}</span>`;
