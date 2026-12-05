/**
 * Public proof card (docs/plans/37-ladder-features.md §1): GET /proof/:token shows one placement that was found live, with
 * its link and the passage. The token is the placement id plus an HMAC (PROOF_SHARE_SECRET), so cards cannot be guessed.
 * Off unless PROOF_ENABLED="true" and the secret is set. noindex: the customer shares it; we never publish it.
 */
import { Hono } from "hono";
import type { Env } from "../env";
import { Db } from "../lib/db";
import { hostOf, readShareToken } from "../lib/proof";
import { ITEM, isItemType, type ItemType } from "../lib/item-types";
import { proofCardPage } from "../lib/results-html";

type Any = Record<string, any>;
export function makeProofRoutes(dbOf: (env: Env) => Pick<Db, "select"> = (env) => new Db(env)) {
  const r = new Hono<{ Bindings: Env }>();
  r.get("/:token", async (c) => {
    if (c.env.PROOF_ENABLED !== "true" || !c.env.PROOF_SHARE_SECRET) return c.notFound();
    const id = await readShareToken(c.env.PROOF_SHARE_SECRET, c.req.param("token")); if (!id) return c.notFound();
    const db = dbOf(c.env);
    const [p] = await db.select<Any>("placements", `id=eq.${id}&verification=eq.supported&select=id,subject_id,url,outlet,observed_at`); if (!p) return c.notFound();
    const [s] = await db.select<Any>("subjects", `id=eq.${p.subject_id}&select=display_name`);
    const [e] = await db.select<Any>("subject_events", `subject_id=eq.${p.subject_id}&kind=eq.result&refs->>placement_id=eq.${id}&select=refs&limit=1`);
    const r0 = e?.refs ?? {}; const item: ItemType = isItemType(r0.item) ? r0.item : "listing";
    return c.html(proofCardPage({ name: String(s?.display_name ?? ""), label: ITEM[item].label, place: String(r0.place ?? p.outlet ?? hostOf(p.url)), url: String(p.url), host: hostOf(p.url),
      found_at: String(r0.found_at ?? p.observed_at), snippet: String(r0.snippet ?? "") }), 200, { "x-robots-tag": "noindex, nofollow", "cache-control": "public, max-age=300", "referrer-policy": "no-referrer" });
  });
  return r;
}
export const proofRoutes = makeProofRoutes();
