# MyMagicMirror

A self-hosted smart display platform for wall screens and magic mirrors.

MyMagicMirror started from [MagicMirror²](https://github.com/MagicMirrorOrg/MagicMirror) ideas and code, but it is now an **independent project**. Layouts, admin tooling, and a built-in plugin suite take it far enough that it is no longer maintained as a MagicMirror fork.

**Display model:** Node.js server + browser (kiosk Chromium/Firefox). **Electron is not part of the product direction.**

## What you get

- **Admin panel** at `/admin` — manage screens, templates, plugins, and media
- **Template layouts** mapped to display regions (free drag/drop layout comes later)
- **Multiple screens** with optional screen loops
- **Content scheduling** for screens and individual blocks
- **Built-in plugins** (calendars, weather, photos, finance, smart home, todo, maps, …) with shared npm dependencies
- **Media library** for uploaded images used on custom screens

Day-to-day development happens on `develop`. Tagged releases are promoted to `master`.

## Requirements

- Node.js **≥ 22.18**
- A display client: **GNOME Kiosk + WebKit** on Ubuntu Wayland (see `kiosk/`), or any browser pointed at the server

## Quick start

```bash
git clone git@github.com:tkff/MyMagicMirror.git
cd MyMagicMirror
git checkout develop
npm install

cp config/config.js.sample config/config.js
# edit config.js: address, port, ipWhitelist, language, …

npm run server
```

Open the mirror UI:

```text
http://localhost:8080/
```

Open the admin UI:

```text
http://localhost:8080/admin/
```

On first run the layout manager seeds `data/layouts/active.json` from the sample. That layout drives which plugins appear on the display. Set `useLayoutManager: false` in `config.js` if you want classic `modules[]` config only.

### Long-run on a Pi / wall display

Prefer **systemd --user** for the server and **GNOME Kiosk Script Session** for the viewer (not PM2):

```bash
./kiosk/enable-server-user.sh
sudo ./kiosk/install-wayland-kiosk.sh   # once: packages + linger
./kiosk/status.sh
```

Then at GDM pick **Kiosk Script Session (Wayland Display Server)** once (gear menu). Details: `kiosk/README.md`.

## Layout & admin

| Path           | Purpose                                        |
| -------------- | ---------------------------------------------- |
| `/`            | Live display                                   |
| `/admin/`      | Layout editor, screens, plugins, media uploads |
| `/api/layout`  | Layout document API                            |
| `/api/plugins` | Plugin catalog                                 |
| `/api/media`   | Media library API                              |
| `/media/<id>`  | Served uploaded media                          |

**Screens** hold blocks. Each block references a catalog plugin, a template slot, config JSON, and an optional schedule. An enabled **screen loop** can rotate active screens on a timer.

Templates live in `data/templates/`. The live layout file is `data/layouts/active.json` (gitignored); `active.json.sample` is the starter.

## Plugins

All plugins live under `modules/<Name>/` and are listed in `modules/plugin-catalog.json` (admin also discovers any other loadable folder under `modules/`). See `modules/README.md`.

Background pictures are a **screen setting** (Admin → Layout → Screen settings → Background), not a placeable module. Pick or drop a picture and set opacity there; runtime uses `modules/Wallpaper/` with `source: "local:Wallpapers"` by default.

Categories include tools, calendars (ICS and calendar views), weather, photos, finance, charts/data, smart home, todo, transport/maps, and audio/video.

Many integrations use API tokens or public endpoints configured per block in admin. OAuth-heavy cloud services are typically connected via ICS feeds, shared image URLs, or the generic JSON plugin with a bearer token.

## Project layout

```text
admin/                 Admin UI (static)
config/                Local config (config.js is gitignored)
data/layouts/          Active layout + sample
data/templates/        Layout templates
data/media/            Uploaded media (gitignored)
js/layout/             Layout store, compiler, schedules
js/admin_api.js        Admin + layout REST API
modules/               All modules (built-in + custom)
modules/Wallpaper/     Background pictures module
modules/plugin-catalog.json
modules/README.md      Module layout rules
scripts/release-to-master.sh
```

## Git workflow

| Branch    | Role                              |
| --------- | --------------------------------- |
| `develop` | Default branch — all ongoing work |
| `master`  | Releases only                     |

Release when ready:

```bash
scripts/release-to-master.sh 1.0.0
```

That merges `develop` → `master`, creates tag `v1.0.0`, pushes both, and checks out `develop` again.

## Configuration notes

- Prefer the **layout manager** + admin for module placement.
- Keep secrets (API keys, tokens) in block config / `config.js` locally — do not commit `config/config.js` or `data/layouts/active.json`.
- Restrict access with `ipWhitelist` (and reverse-proxy auth if exposed beyond LAN).

## Heritage

MyMagicMirror includes code originally from MagicMirror² (MIT). See [LICENSE.md](LICENSE.md). Upstream MagicMirror docs and community remain useful background reading, but this repository is not a drop-in MagicMirror fork and does not track Electron-based MagicMirror releases.

## License

MIT
