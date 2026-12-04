/**
 * Novu sender for the approval digest (docs/plans/34-phase2-plan.md §4, S4). Triggers the Novu workflow `approval-needed`
 * (EU cloud; its one email step goes out through the "Resend PRmonster" integration, from scan@stauniverse.tech) with the
 * DigestPayload as the payload. The idempotency key is the Novu transactionId, so a retried run never mails twice.
 * Used only when NOVU_ENABLED="true" and NOVU_SECRET_KEY is set; any Novu failure falls back to the Resend sender
 * (desks.ts wires `digestNotifier`). Workflow source: work/novu/ in the project workspace.
 */
import type { Env } from "../env";
import { resendNotifier, type ApprovalNotifier } from "./approval-notify";
import { dateline } from "./email-layout";

export const NOVU_API = "https://eu.api.novu.co";
export const NOVU_WORKFLOW = "approval-needed";
export const novuEnabled = (env: { NOVU_ENABLED?: string; NOVU_SECRET_KEY?: string }) => env.NOVU_ENABLED === "true" && !!env.NOVU_SECRET_KEY;

type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

export function novuNotifier(env: Pick<Env, "NOVU_SECRET_KEY" | "NOVU_API_URL">, f: FetchFn = (u, i) => fetch(u, i)): ApprovalNotifier {
  return { provider: "novu", digest: async (to, d, key) => {
    if (!env.NOVU_SECRET_KEY) return { ok: false, error: "novu_not_configured" };
    try {
      const r = await f(`${(env.NOVU_API_URL || NOVU_API).replace(/\/$/, "")}/v1/events/trigger`, {
        method: "POST",
        headers: { authorization: `ApiKey ${env.NOVU_SECRET_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({ name: NOVU_WORKFLOW, to: { subscriberId: to.toLowerCase(), email: to }, payload: { ...d, dateline: d.dateline ?? dateline() }, transactionId: key }),
      });
      // 409: this transactionId was already triggered, so the email is already on its way. Not a failure, no fallback.
      if (r.status === 409) return { ok: true, id: `novu:${key}` };
      if (!r.ok) return { ok: false, error: `novu_${r.status}` };
      const j = await r.json().catch(() => ({})) as { data?: { acknowledged?: boolean; transactionId?: string; status?: string } };
      if (j.data?.acknowledged === false) return { ok: false, error: `novu_${j.data?.status ?? "not_acknowledged"}` };
      return { ok: true, id: `novu:${j.data?.transactionId ?? key}` };
    } catch (e: any) { return { ok: false, error: `novu_${String(e?.message ?? e).slice(0, 60)}` }; }
  } };
}

/** First sender, and the second one only when the first failed. The provider reported is the one that delivered. */
export function withFallback(primary: ApprovalNotifier, fallback: ApprovalNotifier): ApprovalNotifier {
  let last: "resend" | "novu" = primary.provider;
  return { get provider() { return last; }, digest: async (to, d, key) => {
    const a = await primary.digest(to, d, key); if (a.ok) { last = primary.provider; return a; }
    const b = await fallback.digest(to, d, key); last = fallback.provider;
    return b.ok ? { ok: true, id: b.id } : { ok: false, error: `${a.error};${b.error}` };
  } };
}

/** Novu with Resend behind it when NOVU_ENABLED, else Resend alone. */
export function digestNotifier(env: Env, f?: FetchFn): ApprovalNotifier {
  return novuEnabled(env) ? withFallback(novuNotifier(env, f), resendNotifier(env)) : resendNotifier(env);
}
