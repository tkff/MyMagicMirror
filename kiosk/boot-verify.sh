#!/usr/bin/env bash
# Post-boot evidence dump for MagicMirror long-run stack.
# Writes to a path passed as $1 or default under ~/.local/state/magicmirror/.
set -euo pipefail

OUT="${1:-${XDG_STATE_HOME:-$HOME/.local/state}/magicmirror/boot-verify.txt}"
mkdir -p "$(dirname "$OUT")"
{
	echo "=== MagicMirror boot verify ==="
	date -Iseconds
	echo "hostname=$(hostname)"
	echo
	echo "-- linger --"
	loginctl show-user "$(id -un)" -p Linger 2>&1 || true
	echo
	echo "-- magicmirror-server --"
	systemctl --user is-enabled magicmirror-server.service 2>&1 || true
	systemctl --user is-active magicmirror-server.service 2>&1 || true
	systemctl --user status magicmirror-server.service --no-pager -n 20 2>&1 || true
	echo
	echo "-- HTTP --"
	curl -sS -o /dev/null -w "http_code=%{http_code} time=%{time_total}\n" --max-time 15 http://127.0.0.1:8080/ || echo "curl_failed"
	echo
	echo "-- PM2 --"
	if command -v pm2 >/dev/null 2>&1; then
		echo "pm2_binary=$(command -v pm2)"
		pm2 list 2>&1 || true
	else
		echo "pm2_binary=absent"
	fi
	if pgrep -u "$(id -un)" -af 'PM2|pm2' 2>/dev/null; then
		echo "pm2_processes=present"
	else
		echo "pm2_processes=none"
	fi
	echo
	echo "-- session / viewer --"
	echo "XDG_SESSION_TYPE=${XDG_SESSION_TYPE:-} WAYLAND_DISPLAY=${WAYLAND_DISPLAY:-}"
	pgrep -u "$(id -un)" -af 'mm-viewer|gnome-kiosk|gnome-session' 2>/dev/null | head -20 || true
	echo
	echo "-- gnome-kiosk-script --"
	ls -la "$HOME/.local/bin/gnome-kiosk-script" 2>&1 || true
} | tee "$OUT"
echo "Wrote $OUT"
