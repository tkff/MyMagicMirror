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

Pin an annotated `v0.2.x` tag on a live wall. Do not track floating `develop` on the glass. Keep `~/MyMagicMirror` on a clean tag. Prove a candidate in a git worktree on a spare port, then move the live checkout. See the repository [README](../README.md) and **Prove a new tag, then pin it** below.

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
git checkout v0.2.8          # or the newest annotated v0.2.x tag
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

Keep API keys in `config/config.js` and `data/layouts/active.json` on this machine. Those files are gitignored. Do not copy keys into this README or into git. Never quote `data/layouts/active.json`. Never commit it.

`npm run test:unit` and `npm run test:layout` use a temporary layout file and leave gitignored `data/layouts/active.json` unchanged. Keep the live checkout on a clean tag and do other development in a worktree.

## Prove a new tag, then pin it

Keep the glass on the current clean tag until a candidate has passed. Candidate code lives in a git worktree, for example `~/mm-release-wt`. The live server keeps port 8080. The candidate server uses another loopback port, for example 8081, and a throwaway config. Do not point `magicmirror-server` at the worktree for the first look.

Today the live pin pattern is annotated tag `v0.2.8`. The next tag is cut the same way. In the commands below, `v0.2.9` stands for that next tag once it exists. Record the live tag before you move.

On the Pi, after the annotated tag is on GitHub:

```bash
cd ~/MyMagicMirror
git fetch --tags origin
git describe --tags --exact-match   # record the live tag for rollback

git worktree add ~/mm-release-wt v0.2.9   # next tag after today's v0.2.8
cd ~/mm-release-wt
npm ci
```

Give the worktree its own `config/config.js` that listens on loopback, uses the spare port, and keeps the sample whitelist. Start `serveronly` in that worktree only:

```bash
# in the worktree, with a local config that sets port 8081
node ./serveronly
```

Check `http://127.0.0.1:8081/` and `/admin/` from the Pi itself. Confirm the process is the tagged tree (`git describe --tags --exact-match`). Stop that process when the check is done.

`data/layouts/active.json` stays in the live checkout. Copy it only as a private file into the worktree if the candidate must compile the real household layout. Never `git add` it. Never quote it. Never copy it into a pull request, a log paste, or a doc. Prefer a spare-port look at the sample layout first. The live file in `~/MyMagicMirror` stays the one the glass uses.

### Move the live wall

Only after the worktree check, and only onto an annotated tag:

```bash
cd ~/MyMagicMirror
git fetch --tags origin
git checkout v0.2.9
npm ci
systemctl --user restart magicmirror-server.service
./kiosk/status.sh
curl -fsS -o /dev/null http://127.0.0.1:8080/ && echo server-ok
git describe --tags --exact-match
```

`git checkout` of another tag leaves gitignored `data/layouts/active.json` and `config/config.js` in place. Confirm they are still present and still ignored (`git status` should not show them as files to commit). Do not run `git clean` on the live checkout.

If the kiosk viewer does not reload by itself, the viewer’s runtime poll or a session restart is the recovery. A full reboot is a planned kiosk or cold-boot check, not the normal tag-move step.

Remove the worktree when finished:

```bash
git -C ~/MyMagicMirror worktree remove ~/mm-release-wt
```

### Roll back the code to the previous tag

If the live wall is wrong after the move, check out the tag you recorded before the move, reinstall, and restart. Example after a move off `v0.2.8`:

```bash
cd ~/MyMagicMirror
git checkout v0.2.8          # the tag recorded before the move
npm ci
systemctl --user restart magicmirror-server.service
./kiosk/status.sh
```

Rollback is check out the previous annotated tag and restart `magicmirror-server`. It is not a merge, not a reset of `develop`, and not a restore of `active.json` from git. Git never had that file. If a candidate run damaged the live layout file, restore it from a private backup taken before the experiment, still without quoting it or committing it.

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
