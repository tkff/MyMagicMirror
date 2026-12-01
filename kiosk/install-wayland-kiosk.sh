#!/usr/bin/env bash
# Install MagicMirror Wayland kiosk stack on Ubuntu (Pi / aarch64 OK).
# Requires sudo for apt packages, GDM session files (via packages), and linger.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
USER_NAME="${SUDO_USER:-${USER:-$(id -un)}}"
USER_HOME="$(getent passwd "$USER_NAME" | cut -d: -f6)"

echo "==> MagicMirror Wayland kiosk install"
echo "    repo=$REPO user=$USER_NAME home=$USER_HOME"

if [[ "$(id -u)" -ne 0 ]]; then
	echo "Re-running with sudo..."
	exec sudo env MM_REPO="$REPO" "$0" "$@"
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y \
	gnome-kiosk \
	gnome-kiosk-script-session \
	gir1.2-webkit-6.0 \
	gir1.2-gtk-4.0 \
	gir1.2-webkit2-4.1 \
	python3-gi \
	python3-dbus

install -d -o "$USER_NAME" -g "$USER_NAME" \
	"$USER_HOME/.local/bin" \
	"$USER_HOME/.config/gnome-kiosk" \
	"$USER_HOME/.config/systemd/user" \
	"$USER_HOME/.local/state/magicmirror"

install -m 0755 -o "$USER_NAME" -g "$USER_NAME" \
	"$REPO/kiosk/gnome-kiosk-script" \
	"$USER_HOME/.local/bin/gnome-kiosk-script"

install -m 0644 -o "$USER_NAME" -g "$USER_NAME" \
	"$REPO/kiosk/window-config.ini" \
	"$USER_HOME/.config/gnome-kiosk/window-config.ini"

install -m 0644 -o "$USER_NAME" -g "$USER_NAME" \
	"$REPO/kiosk/systemd/magicmirror-server.service" \
	"$USER_HOME/.config/systemd/user/magicmirror-server.service"

chmod +x "$REPO/kiosk/mm-viewer.py"

# Allow user services without interactive login (boot-to-mirror).
loginctl enable-linger "$USER_NAME"

# Disable GNOME animations for a calmer kiosk (best-effort as user).
sudo -u "$USER_NAME" DBUS_SESSION_BUS_ADDRESS="unix:path=/run/user/$(id -u "$USER_NAME")/bus" \
	gsettings set org.gnome.desktop.interface enable-animations false 2>/dev/null || true

# Mark initial setup done so first kiosk boot is quiet.
sudo -u "$USER_NAME" touch "$USER_HOME/.config/gnome-initial-setup-done"

echo
echo "==> Enabling magicmirror-server.service for $USER_NAME"
sudo -u "$USER_NAME" XDG_RUNTIME_DIR="/run/user/$(id -u "$USER_NAME")" \
	systemctl --user daemon-reload
sudo -u "$USER_NAME" XDG_RUNTIME_DIR="/run/user/$(id -u "$USER_NAME")" \
	systemctl --user enable --now magicmirror-server.service

# Retire PM2 if present (best-effort as the mirror user).
sudo -u "$USER_NAME" bash "$REPO/kiosk/disable-legacy-pm2.sh" 2>/dev/null || true

# Persist GDM session (AccountsService; no root).
sudo -u "$USER_NAME" bash "$REPO/kiosk/set-gdm-kiosk-session.sh" 2>/dev/null || true

echo
echo "Installed."
echo "GDM autologin session set to gnome-kiosk-script-wayland when AccountsService allows."
echo "Next:"
echo "  1. Log out or reboot (autologin should enter Kiosk Script Session)."
echo "  2. If still on Ubuntu desktop: ./kiosk/set-gdm-kiosk-session.sh then log out once."
echo "  3. Portrait: ~/.config/monitors.xml (already 'right' / 270° on this mirror)."
echo "  4. PM2 is not part of the stack; ./kiosk/disable-legacy-pm2.sh if it reappears."
echo "  5. Logs: journalctl --user -u magicmirror-server -f"
echo "           tail -f $USER_HOME/.local/state/magicmirror/mm-viewer.log"
echo "           $REPO/kiosk/status.sh"
