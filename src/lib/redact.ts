/**
 * Server-side locking for the brief. The client only ever receives what the viewer's tier may see:
 * locked items keep their shape (a 'locked' flag, labels, counts) but never their text, names or links.
 *   anon  : who you are (identity), labels and counts, outlet domains of verified mentions.
 *   free  : signed in AND owner of the scan: full mention map, gaps, next move, 1st angle (+ its pack), 1st destination (+ its pitch).
 *   paid  : everything (not sold yet).
 */
export type Access = "anon" | "free" | "paid";
type Any = Record<string, any>;

const host = (u: unknown) => { try { return new URL(String(u)).hostname.replace(/^www\./, ""); } catch { return null; } };
const w = (s: unknown) => (String(s ?? "").length * 7) % 30; // placeholder width jitter only; reveals nothing usable

function lockEvidence(x: Any, keepDomain: boolean) {
  return { locked: true, label: x.label ?? null, origin: x.origin ?? "unknown", domain: keepDomain ? host(x.url) : null, w: w(x.claim) };
}

export function redactBrief(content: Any, access: Access): Any {
  if (!content || access === "paid") return content;
  const s: Any = content.sections ?? {};
  const g: Any | undefined = content.strategy;
  const free = access === "free";
  const sections: Any = {
    identity: s.identity ?? [],
    identities: free ? s.identities : { confirmed: (s.identities?.confirmed ?? []).map((i: Any) => ({ kind: i.kind, state: i.state })), uncertain: [] },
    coverage: free ? s.coverage ?? [] : (s.coverage ?? []).map((x: Any) => lockEvidence(x, true)),
    presence: free ? s.presence ?? [] : (s.presence ?? []).map((x: Any) => lockEvidence(x, true)),
    work: free ? s.work ?? [] : (s.work ?? []).map((x: Any) => lockEvidence(x, true)),
    routes: (s.routes ?? []).map(() => ({ locked: true })),
    route_evidence: (s.route_evidence ?? []).map((x: Any) => lockEvidence(x, false)),
    comparables: (s.comparables ?? []).map((x: Any) => lockEvidence(x, false)),
  };
  let strategy: Any | undefined;
  if (g) {
    const dirs: Any[] = g.directions ?? []; const dests: Any[] = g.destinations ?? [];
    strategy = {
      state: g.state, customer_type: g.customer_type, continuation: g.continuation,
      directions: dirs.map((d, i) => (free && i === 0 ? d : { locked: true, w: w(d.headline) })),
      destinations: dests.map((d, i) => (free && i === 0 ? d : { locked: true, output_class: d.output_class ?? null, channel_type: d.channel_type ?? null })),
      next_move: g.next_move ? (free ? g.next_move : { locked: true }) : null,
      route: g.route ? { locked: true } : null,
      chosen: free && g.chosen?.index === 0 ? g.chosen : undefined,
    };
  }
  const artifact = content.artifact ? (free && content.artifact.direction_index === 0 ? content.artifact : { locked: true }) : undefined;
  const pitch = content.pitch ? (free && content.pitch.destination_index === 0 ? content.pitch : { locked: true }) : undefined;
  return {
    subject: content.subject, schema_version: content.schema_version, sections, strategy, artifact, pitch,
    answers: free ? content.answers ?? [] : undefined,
    gaps: free ? content.gaps ?? [] : (content.gaps ?? []).map((x: unknown) => ({ locked: true, w: w(x) })),
    checked: content.checked, disclaimers: content.disclaimers,
  };
}
