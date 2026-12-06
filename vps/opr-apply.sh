#!/usr/bin/env bash
# Apply the Open PageRank relay (vps/opr-relay.caddy) on the runner box. Run as root, with the key in the environment:
#   OPR_KEY='<key from the vault>' REPO_REF=<commit> bash opr-apply.sh
# Touches only: /etc/caddy/opr.env (root 600), a systemd drop-in caddy.service.d/opr.conf, and the @opr block in the
# Caddyfile (backup kept at /etc/caddy/Caddyfile.bak-pre-opr). Caddy is restarted, not reloaded, because {env.OPR_KEY}
# is read from the process environment and a reload keeps the old one. Browserless is not touched.
set -euo pipefail
: "${OPR_KEY:=}"
[ -n "$OPR_KEY" ] || [ -s /etc/caddy/opr.env ] || { echo "OPR_KEY missing and no /etc/caddy/opr.env"; exit 1; }
REPO_REF="${REPO_REF:-feat/app-build}"
CF=/etc/caddy/Caddyfile

[ -z "$OPR_KEY" ] || (umask 077; printf 'OPR_KEY=%s\n' "$OPR_KEY" > /etc/caddy/opr.env)
chown root:root /etc/caddy/opr.env; chmod 600 /etc/caddy/opr.env
mkdir -p /etc/systemd/system/caddy.service.d
printf '[Service]\nEnvironmentFile=/etc/caddy/opr.env\n' > /etc/systemd/system/caddy.service.d/opr.conf

# Always rebuild from the pre-relay backup, so a re-run replaces the block instead of adding a second one.
if [ -f /etc/caddy/Caddyfile.bak-pre-opr ]; then cp -a /etc/caddy/Caddyfile.bak-pre-opr "$CF"; else cp -a "$CF" /etc/caddy/Caddyfile.bak-pre-opr; fi
if ! grep -q 'handle @opr' "$CF"; then
  curl -fsSL "https://raw.githubusercontent.com/founder555/prmonster/${REPO_REF}/vps/opr-relay.caddy" -o /root/opr-relay.caddy
  python3 - "$CF" /root/opr-relay.caddy <<'PY'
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

if ! caddy validate --config "$CF" --adapter caddyfile >/tmp/opr-validate.log 2>&1; then
  cp -a /etc/caddy/Caddyfile.bak-pre-opr "$CF"; rm -f /etc/systemd/system/caddy.service.d/opr.conf
  systemctl daemon-reload; tail -5 /tmp/opr-validate.log; echo "OPR_APPLY=failed_validate (restored)"; exit 1
fi
systemctl daemon-reload
systemctl restart caddy
sleep 4
systemctl is-active caddy
echo "health=$(curl -s -o /dev/null -w '%{http_code}' https://47-237-114-45.sslip.io/health)"
echo "browserless=$(docker ps --format '{{.Names}} {{.Status}}' | grep -i browserless || true)"
echo "OPR_APPLY=ok"
