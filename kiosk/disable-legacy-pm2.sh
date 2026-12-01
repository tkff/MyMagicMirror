#!/usr/bin/env bash
# Remove MagicMirror from the PM2 startup path.
# Safe to run repeatedly. Does not uninstall the global `pm2` package (optional
# leftover used only by updatenotification detection); it clears apps + daemon
# so nothing is respawned on login/boot via PM2.
set -euo pipefail

echo "==> Disabling legacy PM2 MagicMirror startup"

if command -v pm2 >/dev/null 2>&1; then
	# Known historical process names on this host / docs.
	for name in mm-browser mm-server magicmirror-server magicmirror; do
		pm2 stop "$name" 2>/dev/null || true
		pm2 delete "$name" 2>/dev/null || true
	done
	pm2 save --force 2>/dev/null || true
	# Tear down the God Daemon so it is not left idle forever.
	pm2 kill 2>/dev/null || true
else
	echo "pm2 not on PATH; nothing to stop."
fi

# Empty dump so a future accidental `pm2 resurrect` starts nothing.
if [[ -d "${HOME}/.pm2" ]]; then
	printf '[]\n' >"${HOME}/.pm2/dump.pm2"
fi

# No pm2-ucmedia system unit is expected; warn if someone installed pm2 startup.
if systemctl list-unit-files 'pm2-*.service' 2>/dev/null | grep -q '^pm2-'; then
	echo "WARNING: a pm2-*.service unit file still exists. Disable it with:"
	echo "  sudo systemctl disable --now pm2-\$USER"
fi

echo "PM2 apps cleared; daemon stopped (if it was running)."
echo "Preferred stack: systemctl --user enable --now magicmirror-server.service"
echo "See kiosk/README.md"
