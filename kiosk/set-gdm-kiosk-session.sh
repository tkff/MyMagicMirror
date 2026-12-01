#!/usr/bin/env bash
# Persist GDM autologin session = Kiosk Script Session (Wayland).
# No root required: uses AccountsService over the system bus.
# Without this, GDM keeps the last Ubuntu desktop and the mirror panel stays empty.
set -euo pipefail

SESSION_ID="${MM_GDM_SESSION:-gnome-kiosk-script-wayland}"
SESSION_TYPE="${MM_GDM_SESSION_TYPE:-wayland}"
USER_NAME="${SUDO_USER:-${USER:-$(id -un)}}"

if ! command -v gdbus >/dev/null 2>&1; then
	echo "gdbus not found (install libglib2.0-bin)" >&2
	exit 1
fi

python3 - "$USER_NAME" "$SESSION_ID" "$SESSION_TYPE" <<'PY'
import sys
import dbus

user_name, session_id, session_type = sys.argv[1:4]
bus = dbus.SystemBus()
accounts = bus.get_object("org.freedesktop.Accounts", "/org/freedesktop/Accounts")
path = accounts.FindUserByName(user_name, dbus_interface="org.freedesktop.Accounts")
user = bus.get_object("org.freedesktop.Accounts", path)
iface = dbus.Interface(user, "org.freedesktop.Accounts.User")
iface.SetXSession(session_id)
iface.SetSession(session_id)
iface.SetSessionType(session_type)
props = dbus.Interface(user, "org.freedesktop.DBus.Properties")
pi = "org.freedesktop.Accounts.User"
for key in ("Session", "XSession", "SessionType", "AutomaticLogin"):
	print(f"{key}={props.Get(pi, key)}")
print(f"path={path}")
PY

echo "GDM session for $USER_NAME set to $SESSION_ID ($SESSION_TYPE)."
echo "Next graphical login / reboot will use Kiosk Script Session."
echo "To apply without reboot: log out of the current desktop (or: loginctl terminate-session <graphical-session-id>)."
