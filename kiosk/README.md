# Wayland kiosk shell (GNOME Kiosk + WebKit viewer)

Long-run MagicMirror stack on Ubuntu Wayland (Raspberry Pi OK). The Node
`serveronly` process and modules stay unchanged; **PM2 is not used**.

```
GDM (autologin optional)
  └─ GNOME Kiosk Script Session (Wayland)
        └─ ~/.local/bin/gnome-kiosk-script  →  kiosk/mm-viewer.py
              └─ http://127.0.0.1:8080/
systemd --user (linger)
  └─ magicmirror-server.service  →  /usr/bin/node ./serveronly
```

## Layout

| Path                                 | Role                                             |
| ------------------------------------ | ------------------------------------------------ |
| `mm-viewer.py`                       | Fullscreen WebKit viewer                         |
| `gnome-kiosk-script`                 | Crash-loop wrapper → `~/.local/bin/`             |
| `window-config.ini`                  | GNOME Kiosk fullscreen rules                     |
| `systemd/magicmirror-server.service` | `serveronly` under systemd --user                |
| `enable-server-user.sh`              | Install/enable unit; retire PM2; set GDM kiosk   |
| `set-gdm-kiosk-session.sh`           | AccountsService → Kiosk Script Session (no sudo) |
| `disable-legacy-pm2.sh`              | Stop PM2 apps + kill daemon + empty dump         |
| `status.sh`                          | Health report (unit, linger, :8080, PM2, viewer) |
| `install-wayland-kiosk.sh`           | Host packages + linger (**needs sudo**)          |

## Enable / start (ucmedia on `mm`)

```bash
cd ~/MyMagicMirror   # or a worktree that contains these scripts
./kiosk/enable-server-user.sh
./kiosk/status.sh
journalctl --user -u magicmirror-server -n 50 --no-pager
```

One-time host pieces (packages + linger):

```bash
sudo ./kiosk/install-wayland-kiosk.sh
```

Confirm linger and unit:

```bash
loginctl show-user "$USER" -p Linger    # Linger=yes
systemctl --user is-enabled magicmirror-server
systemctl --user is-active magicmirror-server
curl -sf -o /dev/null http://127.0.0.1:8080/ && echo server-ok
```

### GDM session (display)

Autologin may already be on (`/etc/gdm3/custom.conf`). The empty Ubuntu
desktop after reboot happens when AccountsService still has an empty/`ubuntu`
session. Fix automatically (no sudo, no gear menu):

```bash
./kiosk/set-gdm-kiosk-session.sh
# already invoked by enable-server-user.sh / install-wayland-kiosk.sh
```

That sets `Session` / `XSession` = `gnome-kiosk-script-wayland`. Then **log out
once** (or reboot); GDM autologin re-enters **Kiosk Script Session**, which
runs `~/.local/bin/gnome-kiosk-script` → `mm-viewer.py`.

Manual gear fallback (only if dbus set fails): at GDM select user → gear →
**Kiosk Script Session (Wayland Display Server)** → sign in.

Smoke viewer inside the current session (optional; may fail from SSH/agent):

```bash
WAYLAND_DISPLAY=wayland-0 GDK_BACKEND=wayland python3 kiosk/mm-viewer.py
```

## Logs

```bash
journalctl --user -u magicmirror-server -f
tail -f ~/.local/state/magicmirror/mm-viewer.log
./kiosk/status.sh
```

## Roll back display only

GDM → **Ubuntu** session. Leave `magicmirror-server` enabled.

## Retire PM2

```bash
./kiosk/disable-legacy-pm2.sh
# optional: sudo npm uninstall -g pm2
```

`enable-server-user.sh` already calls the disable script before restarting the unit.

## Dependencies

- Runtime fallback: `python3-gi`, `gir1.2-gtk-3.0`, `gir1.2-webkit2-4.1`
- Preferred after install script: `gir1.2-webkit-6.0` + GTK4, `gnome-kiosk`,
  `gnome-kiosk-script-session`
