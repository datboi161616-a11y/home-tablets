#!/usr/bin/env bash
set -euo pipefail
address="${1:?public address of this server}"
here="$(cd "$(dirname "$0")" && pwd)"
data=/var/lib/tablets

if ss -tlnH "sport = :443" | grep -q . && ! systemctl is-active -q tablets; then
  echo "Port 443 is used by something else; nothing was changed."; exit 1
fi
id tablets >/dev/null 2>&1 || useradd --system --home-dir "$data" --shell /usr/sbin/nologin tablets
install -d -o tablets -g tablets -m 700 "$data"
install -d /opt/tablets
install -m 644 "$here/server.mjs" "$here/page.html" /opt/tablets/

if [ ! -f "$data/tls.crt" ]; then
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 \
    -subj "/CN=Tablets" -addext "subjectAltName=IP:$address" \
    -keyout "$data/tls.key" -out "$data/tls.crt" 2>/dev/null
  chown tablets:tablets "$data"/tls.*
  chmod 600 "$data/tls.key"
fi

cat > /etc/systemd/system/tablets.service <<UNIT
[Unit]
Description=Which tablets are online
After=network-online.target
Wants=network-online.target

[Service]
User=tablets
ExecStart=$(command -v node) /opt/tablets/server.mjs $data 443
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$data
UMask=0077
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable -q tablets
systemctl restart tablets
for _ in $(seq 20); do curl -skf -o /dev/null https://127.0.0.1/ && break; sleep 0.5; done
curl -skf -o /dev/null https://127.0.0.1/ || { journalctl -u tablets -n 20 --no-pager; exit 1; }

echo "Running. GitHub secret STATUS_SERVER:"
echo "  https://$address $(openssl x509 -in "$data/tls.crt" -noout -fingerprint -sha256 | cut -d= -f2)"

while [ ! -f "$data/password.json" ]; do
  read -rsp "Choose a password for the tablets page (8 or more characters), then press Enter: " password; echo
  printf '%s' "$password" | sudo -u tablets "$(command -v node)" /opt/tablets/server.mjs "$data" password && echo "Password saved."
done
