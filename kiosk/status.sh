#!/usr/bin/env bash
# Quick health report for the MagicMirror long-run stack on this host.
set -euo pipefail

echo "== MagicMirror startup status =="
echo "host=$(hostname) user=$(id -un) time=$(date -Iseconds)"
echo

echo "-- systemd --user magicmirror-server --"
if systemctl --user status magicmirror-server.service --no-pager -n 0 >/dev/null 2>&1 \
	|| systemctl --user is-enabled magicmirror-server.service >/dev/null 2>&1; then
	echo "enabled=$(systemctl --user is-enabled magicmirror-server.service 2>/dev/null || echo n/a)"
	echo "active=$(systemctl --user is-active magicmirror-server.service 2>/dev/null || echo n/a)"
	systemctl --user show magicmirror-server.service \
		-p MainPID -p NRestarts -p Restart -p MemoryCurrent -p ActiveEnterTimestamp \
		--no-pager 2>/dev/null || true
else
	echo "unit not installed (run ./kiosk/enable-server-user.sh)"
fi
echo

echo "-- linger --"
loginctl show-user "$(id -un)" -p Linger 2>/dev/null || echo "Linger=unknown"
echo

echo "-- HTTP :8080 --"
if curl -sf -o /dev/null --max-time 5 http://127.0.0.1:8080/; then
	echo "http://127.0.0.1:8080/ OK"
else
	echo "http://127.0.0.1:8080/ FAIL"
fi
echo

echo "-- PM2 (should be empty / not used for startup) --"
if command -v pm2 >/dev/null 2>&1; then
	if pgrep -u "$(id -un)" -f 'PM2.*God Daemon' >/dev/null 2>&1; then
		echo "PM2 daemon: RUNNING (unexpected for long-run stack)"
		pm2 list 2>/dev/null || true
	else
		echo "PM2 daemon: not running (good)"
	fi
else
	echo "pm2 not installed"
fi
echo

echo "-- session / viewer --"
echo "XDG_SESSION_TYPE=${XDG_SESSION_TYPE:-} WAYLAND_DISPLAY=${WAYLAND_DISPLAY:-} DISPLAY=${DISPLAY:-}"
python3 - <<'PY' 2>/dev/null || echo "AccountsService session: (unavailable)"
import dbus
bus = dbus.SystemBus()
accounts = bus.get_object("org.freedesktop.Accounts", "/org/freedesktop/Accounts")
path = accounts.FindUserByName("ucmedia", dbus_interface="org.freedesktop.Accounts")
user = bus.get_object("org.freedesktop.Accounts", path)
props = dbus.Interface(user, "org.freedesktop.DBus.Properties")
iface = "org.freedesktop.Accounts.User"
print(
	"AccountsService Session=%s XSession=%s SessionType=%s"
	% (props.Get(iface, "Session"), props.Get(iface, "XSession"), props.Get(iface, "SessionType"))
)
PY
if pgrep -u "$(id -un)" -af 'gnome-session --session' 2>/dev/null | head -3; then
	:
else
	echo "gnome-session: (none listed)"
fi
if pgrep -u "$(id -un)" -f 'mm-viewer\.py' >/dev/null 2>&1; then
	echo "mm-viewer.py: running"
else
	echo "mm-viewer.py: not running (expected until GDM Kiosk Script Session)"
fi
if [[ -x "$HOME/.local/bin/gnome-kiosk-script" ]]; then
	echo "gnome-kiosk-script: installed"
else
	echo "gnome-kiosk-script: missing"
fi
if [[ -f "${XDG_STATE_HOME:-$HOME/.local/state}/magicmirror/mm-viewer.log" ]]; then
	echo "viewer log (last 3):"
	tail -n 3 "${XDG_STATE_HOME:-$HOME/.local/state}/magicmirror/mm-viewer.log" || true
fi
echo


echo "-- useful commands --"
echo "journalctl --user -u magicmirror-server -f"
echo "systemctl --user restart magicmirror-server"
echo "./kiosk/enable-server-user.sh"
echo "./kiosk/disable-legacy-pm2.sh"
