#!/usr/bin/env bash
# Apply the Monid relay (vps/monid-relay.caddy) on the runner box. Run as root, with the key in the environment:
#   MONID_KEY='<key from the vault>' REPO_REF=<commit> bash monid-apply.sh
# Touches only: /etc/caddy/monid.env (root 600), a systemd drop-in caddy.service.d/monid.conf, and the @monid block in the
# Caddyfile (backup kept at /etc/caddy/Caddyfile.bak-pre-monid). Caddy is restarted, not reloaded, because {env.MONID_KEY} is
# read from the process environment and a reload keeps the old one. The key is never echoed. Browserless and the Open
# PageRank relay are not touched (a later opr-apply.sh re-run rebuilds from its own pre-opr backup and would drop this block:
# re-run this script after it).
set -euo pipefail
: "${MONID_KEY:=}"
[ -n "$MONID_KEY" ] || [ -s /etc/caddy/monid.env ] || { echo "MONID_KEY missing and no /etc/caddy/monid.env"; exit 1; }
case "$MONID_KEY" in ""|monid_live_*) ;; *) echo "MONID_KEY does not look like a Monid key"; exit 1;; esac
REPO_REF="${REPO_REF:-feat/app-build}"
CF=/etc/caddy/Caddyfile

if [ -n "$MONID_KEY" ]; then
  # The key works upstream before anything changes (status code only; the key is never printed).
  echo "monid_key_upstream=$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $MONID_KEY" https://api.monid.ai/v1/auth/whoami)"
  (umask 077; printf 'MONID_KEY=%s\n' "$MONID_KEY" > /etc/caddy/monid.env)
fi
unset MONID_KEY
chown root:root /etc/caddy/monid.env; chmod 600 /etc/caddy/monid.env
mkdir -p /etc/systemd/system/caddy.service.d
printf '[Service]\nEnvironmentFile=/etc/caddy/monid.env\n' > /etc/systemd/system/caddy.service.d/monid.conf

# Always rebuild from the pre-monid backup, so a re-run replaces the block instead of adding a second one.
if [ -f /etc/caddy/Caddyfile.bak-pre-monid ]; then cp -a /etc/caddy/Caddyfile.bak-pre-monid "$CF"; else cp -a "$CF" /etc/caddy/Caddyfile.bak-pre-monid; fi
if ! grep -q 'handle @monid' "$CF"; then
  curl -fsSL "https://raw.githubusercontent.com/founder555/prmonster/${REPO_REF}/vps/monid-relay.caddy" -o /root/monid-relay.caddy
  python3 - "$CF" /root/monid-relay.caddy <<'PY'
import re, sys
cf, blk = sys.argv[1], sys.argv[2]
s = open(cf).read()
b = open(blk).read()
m = re.search(r'^\s*prm (\$2[aby]\$\S+)\s*$', s, re.M)
if not m: sys.exit("no existing prm bcrypt line in Caddyfile")
b = "\n".join(l for l in b.splitlines() if not l.startswith("#")).replace("${HASH}", m.group(1)) + "\n"
i = s.rfind('\thandle {\n\t\trespond "not found" 404')
if i < 0: sys.exit("final 404 handle not found")
open(cf, "w").write(s[:i] + b + s[i:])
PY
fi

if ! caddy validate --config "$CF" --adapter caddyfile >/tmp/monid-validate.log 2>&1; then
  cp -a /etc/caddy/Caddyfile.bak-pre-monid "$CF"; rm -f /etc/systemd/system/caddy.service.d/monid.conf
  systemctl daemon-reload; tail -5 /tmp/monid-validate.log; echo "MONID_APPLY=failed_validate (restored)"; exit 1
fi
systemctl daemon-reload
systemctl restart caddy
sleep 4
systemctl is-active caddy
echo "health=$(curl -s -o /dev/null -w '%{http_code}' https://47-237-114-45.sslip.io/health)"
echo "monid_noauth_expect_401=$(curl -s -o /dev/null -w '%{http_code}' https://47-237-114-45.sslip.io/monid/v1/auth/whoami)"
echo "browserless=$(docker ps --format '{{.Names}} {{.Status}}' | grep -i browserless || true)"
echo "MONID_APPLY=ok"
