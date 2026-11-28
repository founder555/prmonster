# 31. Stripe integration review (2026-11-27, test mode)

Account checked: <STRIPE_ACCOUNT_ID> "prmonster sandbox", livemode false, country CY, default currency EUR (our prices are USD).

## What we run today
- Official `stripe` SDK v23.2.0 (fetch client, SubtleCrypto webhook verify) on the Worker. Hosted Checkout, mode subscription, existing Customer (created per user, metadata.user_id), `allow_promotion_codes`, subscription metadata user_id/plan. No card forms on our side (PCI scope SAQ A).
- Prices by lookup_key: prmonster_starter_monthly (<STRIPE_PRICE_ID>, $25/mo), prmonster_pro_monthly (<STRIPE_PRICE_ID>, $100/mo). Created 2026-11-27 by tools/stripe-setup.ts.
- Customer Portal config <STRIPE_PORTAL_CONFIG_ID>: update email/address/tax ID, invoice history, update payment method, cancel at period end with reason.
- Webhook <STRIPE_WEBHOOK_ENDPOINT_ID> (test) to https://prmonster.stauniverse.tech/api/billing/webhook, 6 events. Signature verified, idempotent by event id, state re-read from Stripe. This matches Stripe's recommended pattern.
- Payment methods: default payment method configuration pmc_1UgDvrPvN37SMwiDl5NmerUg (dynamic payment methods). Card on, Link on, Apple Pay on, Google Pay off, SEPA Debit off.

## Against best practice
Good: hosted Checkout + Portal, lookup keys (no hardcoded price ids), webhook as source of truth, idempotency keys on customer/portal creation, fresh read of the subscription instead of trusting event payloads, no secrets client side.

Gaps (none block test mode):
1. Webhook endpoint has `api_version: null`, so events use the account default version. Pin it to the SDK's version (2026-11-18.endive) when recreating for live, so payload shapes never drift.
2. Stripe Tax is off (deliberately). See below.
3. No billing address or tax ID collection in Checkout. Needed once Tax is on (and useful for B2B invoices).
4. Branding is empty (no icon, logo, colors) and no support email on the business profile. Checkout, Portal, receipts and invoice emails all read these.
5. Customer emails (receipts, invoice paid, failed payment, card expiring) are dashboard settings, not code. Turn on before live.
6. Smart Retries and dunning for failed payments: dashboard setting (Billing > Revenue recovery). Our webhook already marks past_due and the account page asks the user to update the card.
7. Account default currency is EUR while prices are USD. Fine (Stripe converts on payout) but Sam should confirm USD is the intended selling currency, or add EUR currency_options to the prices.

## Stripe Tax: kept OFF. What Sam must do before we enable automatic_tax
Current state (API, test mode): tax settings status "pending", no head office, 0 registrations.
1. Dashboard > Settings > Tax (https://dashboard.stripe.com/settings/tax): set the head office address (the legal business address, Cyprus if that is where the company is) and confirm the default tax code. For this product pick a SaaS/digital services code, e.g. "Software as a service (SaaS), business use" or "personal use", whichever matches who buys.
2. Set the default tax behaviour: "exclusive" (tax added on top of $25/$100) or "inclusive" (price includes tax). This changes what customers pay, so it is Sam's call.
3. Dashboard > Tax > Registrations (https://dashboard.stripe.com/tax/registrations): add each place PRmonster is registered to collect tax. For a Cyprus company selling digital services: Cyprus VAT, plus EU OSS (One Stop Shop) for B2C sales to other EU countries once over the EU threshold; add UK, US states, etc. only where actually registered. Stripe only collects where a registration exists. Use the Tax > Monitoring page to see thresholds.
4. Repeat steps 1 to 3 in live mode (test and live settings are separate).
5. Then tell me and I flip it on in code: `automatic_tax: { enabled: true }`, `billing_address_collection: "required"`, `customer_update: { address: "auto", name: "auto" }`, `tax_id_collection: { enabled: true }` on the Checkout session; subscriptions created that way keep automatic tax on renewals. Test with Stripe's tax test addresses first.
Alternative to doing all this: Stripe Managed Payments (Stripe as merchant of record for digital products, they take on VAT/sales tax liability) at https://docs.stripe.com/payments/managed-payments. Worth a look given a one-person company; it changes fees.
Source: https://docs.stripe.com/tax/checkout/page (registrations required; existing customers need billing_address_collection + customer_update[address]=auto).

## Invoicing
- Subscriptions already produce an invoice every period (invoice.paid / invoice.payment_failed reach our webhook); the Portal shows invoice history and PDFs.
- Sam to set in Dashboard > Settings > Billing > Invoices: invoice number prefix, footer/memo (company legal name, address, VAT number once registered), and turn on "Email finalized invoices" and receipts for successful payments. Branding (logo, color, icon) under Settings > Branding applies to invoices too.
- Customer tax IDs: Portal already lets customers add one; Checkout will collect it once `tax_id_collection` is on (step 5 above). Account-level tax ID (PRmonster's own VAT number) goes in Settings > Tax / invoice settings once registered.
- Billing address: not collected now. Will be required with Tax; can be turned on earlier for B2B invoices without Tax.

## Payments
- Dynamic payment methods via the default configuration; Checkout shows whatever is enabled there, no code change needed.
- Link is on (good: faster repeat checkout). Apple Pay on. Google Pay off: turn on in Settings > Payment methods (note: with Stripe Tax, Google Pay in Checkout needs a shipping address or a customer with one, per the Tax doc above).
- SEPA Debit is off; for EU subscriptions it is cheaper than cards but settles slowly and can fail days later (we already handle invoice.payment_failed). Optional.
- Before live: activate the account (charges_enabled is false on this sandbox), add the live webhook with its own signing secret, set the live sk_live/rk_live key as STRIPE_SECRET_KEY, rerun tools/stripe-setup.ts in live mode. Prefer a restricted key (rk_) with only Checkout, Customers, Prices/Products, Subscriptions, Billing Portal, Webhook endpoints read.

## Agent toolkit / CLI / planner
- `npm install -g @stripe/cli` failed (no global write permission in the sandbox). Installed locally instead: stripe CLI 1.55.15 at /tmp/sc (ephemeral).
- `stripe agent setup --json`: detects Claude Code / Codex / Cursor only; none present here, so nothing to install.
- stripe_implementation_planner: lives on the hosted MCP (https://mcp.stripe.com), which needs a real key or OAuth. Our key is only injected by proxy on api.stripe.com, so mcp.stripe.com answered 401, and the local @stripe/mcp 0.3.4 refuses the proxy placeholder (expects sk_/rk_). Not run. To use it, Sam can run `stripe agent setup` on his own machine with Claude Code/Cursor and ask it to review this file; or give a restricted agent key (rk_) for MCP.
