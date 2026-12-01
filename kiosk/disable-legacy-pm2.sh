#!/usr/bin/env bash
# Remove MagicMirror from the PM2 startup path.
# Safe to run repeatedly. Does not uninstall the global `pm2` package (optional
# leftover used only by updatenotification detection); it clears apps + daemon
# so nothing is respawned on login/boot via PM2.
set -euo pipefail

echo "==> Disabling legacy PM2 MagicMirror startup"

# Prefer real binary paths so a ~/.local/bin stub does not recurse.
REAL_PM2=""
for candidate in /usr/bin/pm2 /usr/local/bin/pm2; do
	if [[ -x "$candidate" ]]; then
		REAL_PM2="$candidate"
		break
	fi
done

if [[ -n "$REAL_PM2" ]]; then
	# Known historical process names on this host / docs.
	for name in mm-browser mm-server magicmirror-server magicmirror; do
		"$REAL_PM2" stop "$name" 2>/dev/null || true
		"$REAL_PM2" delete "$name" 2>/dev/null || true
	done
	"$REAL_PM2" save --force 2>/dev/null || true
	# Tear down the God Daemon so it is not left idle forever.
	"$REAL_PM2" kill 2>/dev/null || true
else
	echo "pm2 binary not found under /usr; nothing to stop."
fi

pkill -u "$(id -un)" -f 'PM2.*God Daemon' 2>/dev/null || true

# Empty dump so a future accidental `pm2 resurrect` starts nothing.
mkdir -p "${HOME}/.pm2"
printf '[]\n' >"${HOME}/.pm2/dump.pm2"

# Shadow /usr/bin/pm2 for user PATH and the systemd unit PATH (%h/.local/bin first).
# Full removal still needs: sudo npm uninstall -g pm2
mkdir -p "${HOME}/.local/bin"
cat >"${HOME}/.local/bin/pm2" <<'STUB'
#!/bin/sh
echo "pm2 disabled on this host; use systemctl --user magicmirror-server" >&2
exit 127
STUB
chmod +x "${HOME}/.local/bin/pm2"

# No pm2-ucmedia system unit is expected; warn if someone installed pm2 startup.
if systemctl list-unit-files 'pm2-*.service' 2>/dev/null | grep -q '^pm2-'; then
	echo "WARNING: a pm2-*.service unit file still exists. Disable it with:"
	echo "  sudo systemctl disable --now pm2-\$USER"
fi

echo "PM2 apps cleared; daemon stopped (if it was running)."
echo "User stub installed at ~/.local/bin/pm2 (blocks accidental God Daemon)."
echo "To remove the global package: sudo npm uninstall -g pm2"
echo "Preferred stack: systemctl --user enable --now magicmirror-server.service"
echo "See kiosk/README.md"
