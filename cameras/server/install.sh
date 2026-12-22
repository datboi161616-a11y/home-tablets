#!/usr/bin/env bash
# Sets up (or updates) the camera server on Ubuntu with Node: sudo bash install.sh <public address> [port]
# Its own user, its own folder (/var/lib/cameras), started by systemd. Footage and keys are kept on an update.
set -euo pipefail
address="${1:?public address of this server}"
port="${2:-443}"
here="$(cd "$(dirname "$0")" && pwd)"
data=/var/lib/cameras

if ss -tlnH "sport = :$port" | grep -q . && ! systemctl is-active -q cameras; then
  echo "Port $port is used by something else; nothing was changed."; exit 1
fi
id cameras >/dev/null 2>&1 || useradd --system --home-dir "$data" --shell /usr/sbin/nologin cameras
install -d -o cameras -g cameras -m 700 "$data"
install -d /opt/cameras
install -m 644 "$here/server.mjs" "$here/viewer.html" /opt/cameras/

# Ten years: the tablets trust exactly this certificate, so a new one means setting them up again.
if [ ! -f "$data/tls.crt" ]; then
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 \
    -subj "/CN=Home cameras" -addext "subjectAltName=IP:$address" \
    -keyout "$data/tls.key" -out "$data/tls.crt" 2>/dev/null
  chown cameras:cameras "$data"/tls.*
  chmod 600 "$data/tls.key"
fi

# TZ: footage is filed by the day at home, not the server's.
cat > /etc/systemd/system/cameras.service <<UNIT
[Unit]
Description=Home camera server
After=network-online.target
Wants=network-online.target

[Service]
User=cameras
Environment=TZ=America/New_York
ExecStart=$(command -v node) /opt/cameras/server.mjs $data $port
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
systemctl enable -q cameras
systemctl restart cameras
for _ in $(seq 20); do [ -f "$data/config.json" ] && curl -skf -o /dev/null "https://127.0.0.1:$port/" && break; sleep 0.5; done
curl -skf -o /dev/null "https://127.0.0.1:$port/" || { journalctl -u cameras -n 20 --no-pager; exit 1; }

echo "Running. For setup-camera.ps1:"
echo "  -Server https://$address$([ "$port" = 443 ] || echo ":$port")"
echo "  -Fingerprint $(openssl x509 -in "$data/tls.crt" -noout -fingerprint -sha256 | cut -d= -f2)"
echo "  -Key: sudo grep uploadKey $data/config.json"
echo "Password for the web page: sudo grep viewPassword $data/config.json"
