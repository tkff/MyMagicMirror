#!/usr/bin/env bash
# Phase 0: systemd --user MagicMirror server; stop PM2 browser/server storm.
# No root required.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
UNIT_SRC="$REPO/kiosk/systemd/magicmirror-server.service"
UNIT_DST="$HOME/.config/systemd/user/magicmirror-server.service"

mkdir -p "$HOME/.config/systemd/user" "$HOME/.local/bin" "$HOME/.config/gnome-kiosk" \
	"$HOME/.local/state/magicmirror"

install -m 0644 "$UNIT_SRC" "$UNIT_DST"
install -m 0755 "$REPO/kiosk/gnome-kiosk-script" "$HOME/.local/bin/gnome-kiosk-script"
install -m 0644 "$REPO/kiosk/window-config.ini" "$HOME/.config/gnome-kiosk/window-config.ini"
chmod +x "$REPO/kiosk/mm-viewer.py" "$REPO/kiosk/install-wayland-kiosk.sh" "$REPO/kiosk/enable-server-user.sh"

systemctl --user daemon-reload
systemctl --user enable magicmirror-server.service

# Stop legacy PM2 display client (restart storm) and server before claiming :8080.
if command -v pm2 >/dev/null 2>&1; then
	pm2 stop mm-browser 2>/dev/null || true
	pm2 delete mm-browser 2>/dev/null || true
	pm2 stop mm-server 2>/dev/null || true
	pm2 delete mm-server 2>/dev/null || true
	pm2 save --force 2>/dev/null || true
fi

# Free the port if something else still holds it briefly.
sleep 1
systemctl --user restart magicmirror-server.service

echo "magicmirror-server: $(systemctl --user is-active magicmirror-server.service)"
systemctl --user --no-pager --full status magicmirror-server.service | sed -n '1,15p'
echo
echo "Note: without 'sudo loginctl enable-linger $USER', the user service stops at logout."
echo "Run sudo ./kiosk/install-wayland-kiosk.sh for linger + GNOME Kiosk packages."
