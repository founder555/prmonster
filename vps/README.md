# VPS browser (browserless on Alibaba ECS)

One more browser for the agents, on our own box: open-web reads the Daytona tier blocks, JavaScript pages for the Place
Verifier (saves Cloudflare Browser Rendering minutes), screenshots. Client: `src/lib/runner.ts`.

**Box.** Alibaba ECS `i-t4n5hro0vae36tg7uhva`, Singapore, Ubuntu 22.04, 2 vCPU / 4 GiB, public IP 47.237.114.45.
Hostname `47-237-114-45.sslip.io` (sslip.io wildcard DNS). Inbound: 22 (key only) and 443. Port 80 stays closed; Caddy
gets its certificate with the TLS-ALPN challenge on 443.

**What runs.**
- `browserless` (official image `ghcr.io/browserless/chromium`, pinned in `docker-compose.yml`): Chromium, its own token,
  queue (`CONCURRENT` 3, `QUEUED` 10, then 429), per-session `TIMEOUT` 60 s, health gate on CPU/memory, container memory
  cap 2.5 GiB. Listens on 127.0.0.1:3000 only.
- Caddy: HTTPS, HTTP Basic auth (user `prm`, password = Worker secret `RUNNER_TOKEN`; only its bcrypt hash is on the box),
  adds browserless's token upstream, strips any `?token=`, 1 MB request cap, JSON access log.
- `egress.sh` (systemd `prm-egress`): iptables `DOCKER-USER` rules so the browser container cannot reach private,
  loopback, link-local, CGNAT or metadata ranges (SSRF wall, also against DNS rebinding). The container uses public DNS.
- ufw (22, 443), fail2ban (sshd + a `caddy-prm` jail on 401s), unattended-upgrades, 2 GiB swap.

**Endpoints** (all through Caddy):
- `GET /health`: browserless `/pressure`, no auth.
- `POST /function`, `/content`, `/screenshot`, `/pdf`, `/scrape`: browserless REST, Basic auth.
- `GET /setup-status`: last line of the setup run.

**Worker flags.** `RUNNER_ENABLED` (master), `RUNNER_URL` (var), `RUNNER_TOKEN` (secret), `PROFILES_VPS_BROWSER`
(social.ts Source `vps_browser`). Order in the social chain: Cloudflare, VPS browser, Daytona, Browserbase. The runtime
`browse` tool: VPS browser, Daytona, crawler. Place Verifier renderer: VPS browser, then Cloudflare.

**Setup / update.** As root on the box (Alibaba Cloud Assistant or SSH):
```
curl -fsSL https://raw.githubusercontent.com/founder555/prmonster/<commit>/vps/setup.sh -o /root/prm-setup.sh
RUNNER_AUTH_BCRYPT_B64=<base64 bcrypt of RUNNER_TOKEN> RUNNER_HOST=47-237-114-45.sslip.io REPO_REF=<commit> bash /root/prm-setup.sh
```
Rotate the token: new token into the Worker secret and the vault, its bcrypt hash into the Caddyfile, `systemctl reload caddy`.
Update browserless: change the pinned tag, `docker compose pull && docker compose up -d`.

## Open PageRank relay (prepared 2026-12-06, not applied)

Today's site authority (`src/lib/authority.ts`, Inngest `impact-authority`) reads Open PageRank. Sam's free key is locked to this
box's IP, so the Worker cannot call the API directly. `vps/opr-relay.caddy` is a Caddy block that forwards
`/opr/v1/domains/bulk`, `/opr/v1/usage` and `/opr/v1/health` to openpagerank.keywordseverywhere.com behind the same Basic auth
as the browser (user `prm`, password RUNNER_TOKEN) and sends the key upstream in the `API-OPR` header (the Basic auth header is dropped). Key: vault secret 7b843ada (Open PageRank, free tier 30,000 domains a month, 60 a minute).

Steps (each needs Sam's yes, nothing here was run):
1. On the box: `install -m 600 /dev/null /etc/caddy/opr.env && echo "OPR_KEY=<key from the vault>" > /etc/caddy/opr.env`, then
   `systemctl edit caddy` with `[Service]` `EnvironmentFile=/etc/caddy/opr.env`.
2. Paste the block from `vps/opr-relay.caddy` into `/etc/caddy/Caddyfile` (inside the site, above the final 404 handle; `${HASH}`
   is the existing bcrypt hash line), `caddy validate --config /etc/caddy/Caddyfile`, `systemctl daemon-reload && systemctl reload caddy`.
3. Check: `curl -u prm:$RUNNER_TOKEN https://47-237-114-45.sslip.io/opr/v1/usage` answers the plan and usage.
4. Worker: set `OPENPAGERANK_RELAY` "true" and `AUTHORITY_ENABLED` "true" in wrangler.jsonc, deploy. Without both the job is a no-op.
