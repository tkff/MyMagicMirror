#!/usr/bin/env bash
# Install/enable MagicMirror server under systemd --user and retire PM2 startup.
# No root required for the unit itself; linger needs sudo (install-wayland-kiosk.sh).
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
UNIT_SRC="$REPO/kiosk/systemd/magicmirror-server.service"
UNIT_DST="$HOME/.config/systemd/user/magicmirror-server.service"
DISABLE_PM2="$REPO/kiosk/disable-legacy-pm2.sh"

mkdir -p "$HOME/.config/systemd/user" "$HOME/.local/bin" "$HOME/.config/gnome-kiosk" \
	"$HOME/.local/state/magicmirror"

install -m 0644 "$UNIT_SRC" "$UNIT_DST"
install -m 0755 "$REPO/kiosk/gnome-kiosk-script" "$HOME/.local/bin/gnome-kiosk-script"
install -m 0644 "$REPO/kiosk/window-config.ini" "$HOME/.config/gnome-kiosk/window-config.ini"
chmod +x "$REPO/kiosk/mm-viewer.py" \
	"$REPO/kiosk/install-wayland-kiosk.sh" \
	"$REPO/kiosk/enable-server-user.sh" \
	"$REPO/kiosk/disable-legacy-pm2.sh" \
	"$REPO/kiosk/set-gdm-kiosk-session.sh" \
	"$REPO/kiosk/status.sh" \
	"$REPO/kiosk/boot-verify.sh"

# Free :8080 and stop the idle PM2 daemon before claiming the port.
if [[ -x "$DISABLE_PM2" ]]; then
	bash "$DISABLE_PM2"
fi

# Persist GDM autologin → Kiosk Script Session (no sudo; AccountsService dbus).
if [[ -x "$REPO/kiosk/set-gdm-kiosk-session.sh" ]]; then
	bash "$REPO/kiosk/set-gdm-kiosk-session.sh" || echo "WARNING: could not set GDM kiosk session"
fi

systemctl --user daemon-reload
systemctl --user enable magicmirror-server.service
systemctl --user restart magicmirror-server.service

echo
echo "magicmirror-server: $(systemctl --user is-active magicmirror-server.service)"
systemctl --user --no-pager --full status magicmirror-server.service | sed -n '1,18p'
echo

ready=0
for _ in $(seq 1 30); do
	if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:8080/; then
		ready=1
		break
	fi
	sleep 1
done
if [[ "$ready" -ne 1 ]]; then
	echo "WARNING: http://127.0.0.1:8080/ not ready yet; check:"
	echo "  journalctl --user -u magicmirror-server -n 80 --no-pager"
	exit 1
fi
echo "server-ok http://127.0.0.1:8080/"

linger="$(loginctl show-user "$USER" -p Linger --value 2>/dev/null || echo unknown)"
echo "loginctl Linger=$linger"
if [[ "$linger" != "yes" ]]; then
	echo "Note: without linger, the user service stops at logout."
	echo "Run: sudo ./kiosk/install-wayland-kiosk.sh"
fi
echo
echo "Display: GDM Session/XSession should be gnome-kiosk-script-wayland (set above)."
echo "If the panel is still Ubuntu desktop, log out once (autologin will re-enter kiosk),"
echo "or: loginctl terminate-session <seat0-session-id>"
echo "See kiosk/README.md"
