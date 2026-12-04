#!/bin/bash
# One-shot, idempotent setup of the PRmonster VPS browser on Ubuntu 22.04. Run as root with:
#   RUNNER_AUTH_BCRYPT_B64=<base64 of the bcrypt hash of RUNNER_TOKEN>  RUNNER_HOST=<TLS hostname>  REPO_REF=<git commit>
# Only the bcrypt hash of the caller token comes to this box. Tools: ufw, fail2ban, unattended-upgrades, Docker + Compose
# (get.docker.com), Caddy (official apt repo), browserless (pinned image). Progress: /var/log/prm-setup.log, GET /setup-status.
set -euo pipefail
exec > >(tee -a /var/log/prm-setup.log) 2>&1
: "${RUNNER_AUTH_BCRYPT_B64:?}" "${RUNNER_HOST:?}" "${REPO_REF:?}"
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
RAW="https://raw.githubusercontent.com/founder555/prmonster/${REPO_REF}/vps"
mkdir -p /var/lib/prm-setup /opt/prm-runner; chmod 755 /var/lib/prm-setup
st() { echo "$(date -u +%FT%TZ) $*" | tee /var/lib/prm-setup/status.txt; chmod 644 /var/lib/prm-setup/status.txt; }
trap 'st "FAILED at line $LINENO (see /var/log/prm-setup.log)"' ERR
st "start ${REPO_REF}"

apt-get update -y
apt-get install -y ufw fail2ban unattended-upgrades curl ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https openssl

st "hardening"
ufw default deny incoming; ufw default allow outgoing
ufw allow 22/tcp; ufw allow 443/tcp
ufw --force enable
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\nAPT::Periodic::AutocleanInterval "7";\n' > /etc/apt/apt.conf.d/20auto-upgrades
systemctl enable --now unattended-upgrades
printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin prohibit-password\n' > /etc/ssh/sshd_config.d/10-prm-hardening.conf
if sshd -t; then systemctl reload ssh || true; fi
if [ ! -f /swapfile ]; then fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab; fi

st "files"
for f in docker-compose.yml egress.sh prm-egress.service caddy-prm.conf jail-prm.local; do curl -fsSL "$RAW/$f" -o "/opt/prm-runner/$f"; done
chmod 755 /opt/prm-runner/egress.sh
if [ ! -s /opt/prm-runner/.env ]; then (umask 077; echo "BL_TOKEN=$(openssl rand -hex 32)" > /opt/prm-runner/.env); fi
chmod 600 /opt/prm-runner/.env

st "docker"
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh
systemctl enable --now docker
cp /opt/prm-runner/prm-egress.service /etc/systemd/system/prm-egress.service
systemctl daemon-reload; systemctl enable prm-egress; systemctl restart prm-egress

st "browserless"
cd /opt/prm-runner && docker compose pull && docker compose up -d

st "caddy"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi
HASH="$(echo "$RUNNER_AUTH_BCRYPT_B64" | base64 -d)"
(umask 077; grep '^BL_TOKEN=' /opt/prm-runner/.env > /etc/caddy/prm.env)
chown root:caddy /etc/caddy/prm.env; chmod 640 /etc/caddy/prm.env
mkdir -p /etc/systemd/system/caddy.service.d
printf '[Service]\nEnvironmentFile=/etc/caddy/prm.env\n' > /etc/systemd/system/caddy.service.d/prm.conf
mkdir -p /var/log/caddy; touch /var/log/caddy/prm-access.log; chown -R caddy:caddy /var/log/caddy
cat > /etc/caddy/Caddyfile <<CADDY
{
	admin localhost:2019
}
${RUNNER_HOST} {
	header -Server
	log {
		output file /var/log/caddy/prm-access.log {
			roll_size 20MiB
			roll_keep 5
		}
		format json
	}
	request_body {
		max_size 1MB
	}
	handle /setup-status {
		root * /var/lib/prm-setup
		rewrite * /status.txt
		file_server
	}
	handle /health {
		rewrite * /pressure
		reverse_proxy 127.0.0.1:3000 {
			header_up Authorization "Bearer {env.BL_TOKEN}"
		}
	}
	@api path /content /screenshot /function /pdf /scrape /pressure
	handle @api {
		basic_auth {
			prm ${HASH}
		}
		uri query -token
		reverse_proxy 127.0.0.1:3000 {
			header_up Authorization "Bearer {env.BL_TOKEN}"
			transport http {
				response_header_timeout 90s
			}
		}
	}
	handle {
		respond "not found" 404
	}
}
CADDY
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
systemctl daemon-reload; systemctl enable caddy; systemctl restart caddy

st "fail2ban"
cp /opt/prm-runner/caddy-prm.conf /etc/fail2ban/filter.d/caddy-prm.conf
cp /opt/prm-runner/jail-prm.local /etc/fail2ban/jail.d/prm.local
systemctl enable fail2ban; systemctl restart fail2ban

st "check"
BL="$(sed -n 's/^BL_TOKEN=//p' /opt/prm-runner/.env)"
for i in $(seq 1 30); do curl -fsS -H "Authorization: Bearer $BL" http://127.0.0.1:3000/pressure >/dev/null 2>&1 && break; sleep 4; done
if curl -fsS -H "Authorization: Bearer $BL" http://127.0.0.1:3000/pressure >/dev/null; then st "done ${REPO_REF}"; else st "browserless did not answer: docker compose -f /opt/prm-runner/docker-compose.yml logs"; fi
