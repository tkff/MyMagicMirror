# Modules

## Layout rule

All modules live under `modules/<ModuleName>/`. There is no `modules/default/` tree.

| Path                          | Role                                              |
| ----------------------------- | ------------------------------------------------- |
| `modules/<Name>/`             | First-party and third-party modules               |
| `modules/defaultmodules.js`   | Built-in name list (updatenotification / tooling) |
| `modules/utils.js`            | Shared client helpers                             |
| `modules/plugin-catalog.json` | Admin module catalog (plus disk discovery)        |

Third-party clones (`internet-monitor`, `Hsl-stops`, `calendar_monthly`, …) stay gitignored unless allowlisted.

## Background pictures (`Wallpaper`)

Lives at `modules/Wallpaper/`.

Configure `source`:

- `local:Wallpapers` — images in `modules/Wallpaper/Wallpapers/` (default)
- `local:/absolute/path/to/folder` — any local directory
- `https://…` / `http://…` — single image URL
- Remote catalogs still supported (`bing`, Reddit paths, Flickr, etc.)

Portrait mirror defaults: `orientation: "vertical"`, `size: "cover"`, dimming `filter` so overlays stay readable.

## Loader note

Module names resolve from `modules/<Name>/`. Legacy config entries of the form `default/<Name>` are normalized to `<Name>` so existing layouts keep working after the flatten.
