# Modules

## Layout rule

Add **new and custom modules only under** `modules/<ModuleName>/`.

Do **not** add new plugins under `modules/default/`. That tree holds the existing built-in plugin suite shipped with MyMagicMirror; it remains for compatibility with `defaultmodules.js` and the admin catalog, but it is not the place for new work.

| Path                          | Role                                                                  |
| ----------------------------- | --------------------------------------------------------------------- |
| `modules/<Name>/`             | First-party and third-party modules you install or author (preferred) |
| `modules/default/<Name>/`     | Built-in plugin suite (legacy location; do not grow it)               |
| `modules/plugin-catalog.json` | Admin plugin catalog                                                  |

Third-party clones under `modules/` stay gitignored except allowlisted first-party modules (currently `Wallpaper`).

## Background pictures (`Wallpaper`)

Lives at `modules/Wallpaper/` (not under `default/`).

Configure `source`:

- `local:Wallpapers` — images in `modules/Wallpaper/Wallpapers/` (default)
- `local:/absolute/path/to/folder` — any local directory
- `https://…` / `http://…` — single image URL
- Remote catalogs still supported (`bing`, Reddit paths, Flickr, etc.)

Portrait mirror defaults: `orientation: "vertical"`, `size: "cover"`, dimming `filter` so overlays stay readable.

## Loader note

Names listed in `modules/default/defaultmodules.js` always resolve from `modules/default/`, even if a same-named folder exists under `modules/`. Keep new module names out of that list so they load from `modules/<Name>/`.
