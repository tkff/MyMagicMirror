# Wayland kiosk (Ubuntu + WebKit)

Always-on display path for MyMagicMirror: Ubuntu Wayland, GNOME Kiosk, the WebKit viewer in this folder, and `magicmirror-server` as a systemd **user** service. Node `serveronly` still serves the wall. PM2 is not used.

A laptop or desktop browser pointed at `npm run server` is enough to try the product. Use this folder when the machine should boot into a fullscreen wall.

The kiosk scripts expect the checkout at `~/MyMagicMirror`. The systemd unit starts `/usr/bin/node`, so Node.js ≥ 22.18 must be installed at that path.

```text
GDM (autologin optional)
  └─ GNOME Kiosk Script Session (Wayland)
        └─ ~/.local/bin/gnome-kiosk-script  →  kiosk/mm-viewer.py
              └─ http://127.0.0.1:8080/
systemd --user (linger)
  └─ magicmirror-server.service  →  /usr/bin/node ./serveronly
```

Pin an annotated `v0.2.x` tag on a live wall. Do not track floating `develop` on the glass. See the repository [README](../README.md).

## Layout

| Path                                 | Role                                                     |
| ------------------------------------ | -------------------------------------------------------- |
| `mm-viewer.py`                       | Fullscreen WebKit viewer                                 |
| `gnome-kiosk-script`                 | Crash-loop wrapper → `~/.local/bin/`                     |
| `window-config.ini`                  | GNOME Kiosk fullscreen rules                             |
| `systemd/magicmirror-server.service` | `serveronly` under systemd --user                        |
| `enable-server-user.sh`              | Install/enable unit; retire PM2; set GDM kiosk           |
| `set-gdm-kiosk-session.sh`           | AccountsService → Kiosk Script Session (no sudo)         |
| `disable-legacy-pm2.sh`              | Stop leftover PM2 apps if they exist                     |
| `status.sh`                          | Health report (unit, linger, :8080, PM2, viewer)         |
| `install-wayland-kiosk.sh`           | Host packages + linger (**needs sudo**)                  |
| `test_mm_viewer.py`                  | Viewer unit tests (`python3 kiosk/test_mm_viewer.py -v`) |

## Enable and start

On the Ubuntu machine, as the user who will own the display:

```bash
cd ~/MyMagicMirror
git fetch --tags origin
git checkout v0.2.6          # or the newest annotated v0.2.x tag
npm ci
cp -n config/config.js.sample config/config.js

sudo ./kiosk/install-wayland-kiosk.sh
./kiosk/enable-server-user.sh
./kiosk/status.sh
journalctl --user -u magicmirror-server -n 50 --no-pager
```

Confirm linger and the unit:

```bash
loginctl show-user "$USER" -p Linger    # Linger=yes
systemctl --user is-enabled magicmirror-server
systemctl --user is-active magicmirror-server
curl -sf -o /dev/null http://127.0.0.1:8080/ && echo server-ok
```

Without linger, the user service stops at logout. `install-wayland-kiosk.sh` enables linger.

### GDM session (display)

Autologin may already be on (`/etc/gdm3/custom.conf`). An empty Ubuntu desktop after reboot happens when AccountsService still has an empty or `ubuntu` session. The enable and install scripts call:

```bash
./kiosk/set-gdm-kiosk-session.sh
```

That sets `Session` / `XSession` = `gnome-kiosk-script-wayland`. Log out once or reboot so GDM enters **Kiosk Script Session**, which runs `~/.local/bin/gnome-kiosk-script` → `mm-viewer.py`.

If the dbus set fails: at GDM select the user → gear → **Kiosk Script Session (Wayland Display Server)** → sign in.

Optional smoke of the viewer inside the current session (may fail from SSH):

```bash
WAYLAND_DISPLAY=wayland-0 GDK_BACKEND=wayland python3 kiosk/mm-viewer.py
```

## Secrets

Keep API keys in `config/config.js` and `data/layouts/active.json` on this machine. Those files are gitignored. Do not copy keys into this README or into git.

## Logs

```bash
journalctl --user -u magicmirror-server -f
tail -f ~/.local/state/magicmirror/mm-viewer.log
./kiosk/status.sh
```

## Roll back display only

GDM → **Ubuntu** session. Leave `magicmirror-server` enabled if you still want the wall in a browser.

## Retire PM2

```bash
./kiosk/disable-legacy-pm2.sh
```

`enable-server-user.sh` already calls the disable script before restarting the unit.

## Dependencies

- Runtime fallback: `python3-gi`, `gir1.2-gtk-3.0`, `gir1.2-webkit2-4.1`
- Preferred after the install script: `gir1.2-webkit-6.0` + GTK 4, `gnome-kiosk`, `gnome-kiosk-script-session`
- Node.js ≥ 22.18 at `/usr/bin/node`
