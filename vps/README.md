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

## Open PageRank relay

Today's site authority (`src/lib/authority.ts`, Inngest `impact-authority`) reads Open PageRank. Sam's free key is locked to this
box's IP, so the Worker cannot call the API directly. `vps/opr-relay.caddy` is a Caddy block that forwards
`/opr/v1/domains/bulk`, `/opr/v1/usage` and `/opr/v1/health` to openpagerank.keywordseverywhere.com behind the same Basic auth
as the browser (user `prm`, password RUNNER_TOKEN) and replaces the Basic auth with the key as `Authorization: Bearer` upstream (the API refuses an API-OPR header). Key: vault secret 7b843ada (Open PageRank, free tier 30,000 domains a month, 60 a minute).

Apply (Sam's yes 2026-12-06 22:03 EET): `vps/opr-apply.sh`, run as root through Alibaba Cloud Assistant with the key passed
as a command parameter: `curl -fsSL https://raw.githubusercontent.com/founder555/prmonster/<commit>/vps/opr-apply.sh -o /root/opr-apply.sh && OPR_KEY='{{oprkey}}' REPO_REF=<commit> bash /root/opr-apply.sh`.
It writes `/etc/caddy/opr.env` (root 600), adds the drop-in `caddy.service.d/opr.conf` (`EnvironmentFile=/etc/caddy/opr.env`,
next to the existing `prm.conf`), backs up the Caddyfile to `/etc/caddy/Caddyfile.bak-pre-opr`, inserts the block above the
final 404 handle with the existing bcrypt line, validates (restores the backup on failure) and **restarts** Caddy: a reload
keeps the old process environment, so `{env.OPR_KEY}` would stay empty. Browserless is not touched.

Check: `curl -u prm:$RUNNER_TOKEN -X POST https://47-237-114-45.sslip.io/opr/v1/domains/bulk -H 'content-type: application/json' -d '{"domains":["google.com"]}'`.
Worker: `OPENPAGERANK_RELAY` "true" lets the job reach the relay; `AUTHORITY_ENABLED` stays "false" until Sam's yes for the feature.
Rollback: `cp /etc/caddy/Caddyfile.bak-pre-opr /etc/caddy/Caddyfile; rm /etc/systemd/system/caddy.service.d/opr.conf /etc/caddy/opr.env; systemctl daemon-reload; systemctl restart caddy`.
