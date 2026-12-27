# MyMagicMirror

MyMagicMirror is a self-hosted home wall display. You run it on your own machine, arrange screens in a browser admin, and leave it showing time, weather, calendars, news, and the other modules you place.

The working name in this repository is **MyMagicMirror**. This is independent software descended from [MagicMirror²](https://github.com/MagicMirrorOrg/MagicMirror) ideas and code. It is not the official MagicMirror project at [magicmirror.builders](https://magicmirror.builders).

The display is look-only. Touch is not implemented.

## What you run

| Ref                     | Meaning                                                                   |
| ----------------------- | ------------------------------------------------------------------------- |
| Annotated tags `v0.2.x` | What you pin on a live wall                                               |
| `develop`               | Day-to-day product work. Contributors check this out. Operators pin a tag |
| `master`                | Old MagicMirror 2.32. That branch is not the live product                 |

Runtime is Node `serveronly`. Start it with `npm run server`. The stack uses no Electron.

## Requirements

- Node.js **≥ 22.18**
- A browser pointed at the server, **or** the supported always-on kiosk: Ubuntu Wayland + WebKit + a systemd user service (see below)

## Install and run

Start with a browser against `serveronly`. That path is enough to try the wall, edit layouts, and develop.

Clone the repository and pin a release tag:

```bash
git clone https://github.com/tkff/MyMagicMirror.git
cd MyMagicMirror
git fetch --tags origin
git tag -l 'v0.2.*'
git checkout v0.2.8
```

Replace `v0.2.8` with the newest annotated `v0.2.x` tag you want to run. Contributors who will change code check out `develop` instead of a tag.

Install dependencies, copy the sample config, and start the server:

```bash
npm ci
cp config/config.js.sample config/config.js
# edit config.js if needed: language, locale, port, ipWhitelist
npm run server
```

`npm install` works as well as `npm ci`. Keep `ipWhitelist` on loopback until you have a deliberate reason to open admin beyond this machine. Sample config already listens on localhost.

Open the wall and admin on that machine:

```text
http://localhost:8080/
http://localhost:8080/admin/
```

On first run the layout manager seeds `data/layouts/active.json` from `data/layouts/active.json.sample`. Edit screens in admin and use Save or Save & Apply. Set `useLayoutManager: false` in `config.js` only if you want the classic `modules[]` list.

To update a live wall later, keep the checkout on the current clean tag until a candidate has passed. Prove the new tag in a git worktree on a spare port, then check out that tag, run `npm ci`, and restart the server. Keep a live wall on a pinned tag. Full kiosk steps, including worktree staging and rollback, are in [`kiosk/README.md`](kiosk/README.md).

### Secrets

API keys and tokens stay on the machine in gitignored files:

- `config/config.js`
- `data/layouts/active.json`

Do not commit those files. Do not put keys in pull requests, screenshots, or this repository. Regional services such as Digitransit/HSL need **your own** keys, entered in admin or local config.

A blank password field on save restores the value already stored in the layout. Layout and compiled-layout APIs redact secrets for clients that are not loopback.

### Always-on kiosk (Ubuntu Wayland)

The supported always-on path is Ubuntu with a Wayland session, GNOME Kiosk, the WebKit viewer in `kiosk/`, and `magicmirror-server` as a systemd user service.

Clone or check out the release into `~/MyMagicMirror`. The user unit and the kiosk script load that path, and the service starts `/usr/bin/node`.

```bash
cd ~/MyMagicMirror
git fetch --tags origin
git checkout v0.2.8
npm ci
cp -n config/config.js.sample config/config.js

sudo ./kiosk/install-wayland-kiosk.sh   # packages + linger; once
./kiosk/enable-server-user.sh
./kiosk/status.sh
```

Then log out or reboot so GDM can enter **Kiosk Script Session (Wayland Display Server)**. Full steps, logs, and rollback: [`kiosk/README.md`](kiosk/README.md).

Any always-on computer that can run Node ≥ 22.18 and show a browser fullscreen can host the server. The documented kiosk packaging is the Ubuntu Wayland path above.

## Layout and admin

| Path           | Purpose                                        |
| -------------- | ---------------------------------------------- |
| `/`            | Live display                                   |
| `/admin/`      | Layout editor, screens, modules, media uploads |
| `/api/layout`  | Layout document API                            |
| `/api/plugins` | Plugin catalog                                 |
| `/api/media`   | Media library API                              |
| `/media/<id>`  | Served uploaded media                          |

A screen picks a template. Blocks sit in template slots. One Save writes every module. Background is a screen setting (Admin → Layout → Screen settings → Background). Templates live in `data/templates/`. The live layout file `data/layouts/active.json` is gitignored.

Set `language` and `locale` in `config/config.js`. Sample defaults are English (`en` / `en-US`); any supported language is choosable. Core wall strings load from `translations/`. Modules that ship their own files (including HSL in English, Finnish, and Swedish) follow `language` unless a module option overrides them. Admin is English. Leave a timezone field empty to use this machine's timezone; enter any IANA name such as `UTC` or `America/Chicago` when a schedule or clock should use another zone.

## Modules

Modules live under `modules/<Name>/` and are listed in `modules/plugin-catalog.json`. See [`modules/README.md`](modules/README.md).

Clock, weather, calendars, news, compliments, rain map, QR, and internet monitor are useful in most places. `hsl-stops` and `hsl-timetable` are first-party modules for HSL / Digitransit. Add them when that network is yours, with your own Digitransit key.

## Project layout

```text
admin/                 Admin UI
config/                Local config (config.js is gitignored)
data/layouts/          Active layout (gitignored) + sample
data/templates/        Layout templates
data/media/            Uploaded media (gitignored)
js/layout/             Layout store, compiler, schedules
kiosk/                 Ubuntu Wayland viewer and systemd user unit
modules/               Modules and plugin catalog
serveronly/            Node server entry
```

## Contributing

Branch from `develop` and open pull requests against `develop`. Before a pull request, run `npm run test:unit`, `npm run test:layout`, and `python3 kiosk/test_mm_viewer.py -v`. See [`CONTRIBUTING.md`](CONTRIBUTING.md) for the merge bar while GitHub Actions still produces no repository workflow runs, and after those jobs run.

## Support

Pull requests on this repository are welcome.

GitHub Issues are disabled on this repository. Do not file GitHub issues here.

This is community open source. There is no remote access to home machines, no hosted account, and no shared API keys. Regional APIs need keys you create and keep on your own install.

Touch is not implemented.

## Heritage

MyMagicMirror includes code originally from MagicMirror² (MIT). See [LICENSE.md](LICENSE.md). Upstream MagicMirror docs can still help with module-shaped config. This repository does not track upstream MagicMirror releases.

## License

MIT
