# Wayland kiosk shell (GNOME Kiosk + WebKit viewer)

Replaces Electron / Firefox-on-Ubuntu-desktop as the MagicMirror display path on
Ubuntu Wayland (Raspberry Pi OK). The MM² Node server and modules stay unchanged.

## Layout

| Path                                 | Role                                                             |
| ------------------------------------ | ---------------------------------------------------------------- |
| `mm-viewer.py`                       | Fullscreen WebKit viewer (`http://127.0.0.1:8080/`)              |
| `gnome-kiosk-script`                 | Crash-loop wrapper installed to `~/.local/bin/`                  |
| `window-config.ini`                  | GNOME Kiosk fullscreen rules                                     |
| `systemd/magicmirror-server.service` | `serveronly` under systemd --user                                |
| `install-wayland-kiosk.sh`           | One-shot host install (**needs sudo**)                           |
| `enable-server-user.sh`              | Phase 0 only: systemd server + stop PM2 browser/server (no sudo) |

## Switch / test

### Phase 0 (no sudo)

```bash
cd ~/MyMagicMirror
./kiosk/enable-server-user.sh
curl -sf -o /dev/null http://127.0.0.1:8080/ && echo server-ok
journalctl --user -u magicmirror-server -n 50 --no-pager
```

Smoke-test the viewer inside the **current** Ubuntu session (temporary):

```bash
WAYLAND_DISPLAY=wayland-0 python3 kiosk/mm-viewer.py
# Quit with Alt+F4 / close; does not switch GDM session.
```

### Phase 1 (sudo once)

```bash
sudo ./kiosk/install-wayland-kiosk.sh
```

Then on the attached display:

1. Log out (or reboot).
2. GDM gear menu → **Kiosk Script Session (Wayland Display Server)**.
3. Sign in as the mirror user (`ucmedia` on this machine).

Portrait: `~/.config/monitors.xml` already uses `<rotation>right</rotation>` (HDMI-1
SyncMaster) — same as the previous Electron `rotation=270` panel.

### Logs

```bash
journalctl --user -u magicmirror-server -f
tail -f ~/.local/state/magicmirror/mm-viewer.log
```

### Roll back to Ubuntu desktop

At GDM, pick **Ubuntu** instead of Kiosk Script Session. Server can keep running.

## Dependencies

- Runtime today: `python3-gi`, `gir1.2-gtk-3.0`, `gir1.2-webkit2-4.1` (fallback toolkit).
- Preferred after install script: `gir1.2-webkit-6.0` + GTK4, `gnome-kiosk`, `gnome-kiosk-script-session`.
