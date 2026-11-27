/**
 * Creates or finds PRmonster's Stripe Products/Prices by lookup_key (prmonster_starter_monthly $25,
 * prmonster_pro_monthly $100, USD, monthly) and a default Customer Portal configuration. Safe to rerun.
 *   STRIPE_SECRET_KEY=sk_... npx tsx tools/stripe-setup.ts
 * Same as POST /api/billing/ops/setup (x-debug-token) on the Worker.
 */
import { ensurePrices, stripeClient, WEBHOOK_EVENTS } from "../src/lib/billing.ts";

const key = process.env.STRIPE_SECRET_KEY;
if (!key) { console.error("STRIPE_SECRET_KEY is not set"); process.exit(1); }
const report = await ensurePrices(stripeClient(key));
console.log(JSON.stringify({ mode: key.startsWith("sk_live") || key.startsWith("rk_live") ? "live" : "test", ...report, webhook_url: "https://prmonster.stauniverse.tech/api/billing/webhook", webhook_events: WEBHOOK_EVENTS }, null, 2));
