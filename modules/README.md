# Modules

## Layout rule

All modules live under `modules/<ModuleName>/`. There is no `modules/default/` tree.

| Path                          | Role                                              |
| ----------------------------- | ------------------------------------------------- |
| `modules/<Name>/`             | First-party and third-party modules               |
| `modules/defaultmodules.js`   | Built-in name list (updatenotification / tooling) |
| `modules/utils.js`            | Shared client helpers                             |
| `modules/plugin-catalog.json` | Admin module catalog (plus disk discovery)        |

Third-party clones (`internet-monitor`, `calendar_monthly`, …) stay gitignored unless allowlisted. Built-in `hsl-stops` and `hsl-timetable` use Digitransit Routing API v2 for HSL departures.

## Catalog honesty

`modules/plugin-catalog.json` rows have `kind`:

| `kind`   | Meaning                                                                                         |
| -------- | ----------------------------------------------------------------------------------------------- |
| `module` | A real module folder (or a first-class view of one, such as weather current vs forecast)        |
| `recipe` | A named configuration of a shared module. `recipeOf` is that module (`calendar`, `jsondata`, …) |

Recipe rows stay in the catalog so useful shortcuts (Google Calendar ICS, Dropbox image URL, Fitbit JSON) remain placeable. Admin labels them as recipes so they do not look like separate products.

HSL rows use `scope: "regional"` and category **Regional transit**. They stay first-class; they are not the default identity of the catalog. Background / Wallpaper is a screen setting (`placeable: false`). If a catalog `module` folder is missing on disk, the loaded catalog marks that row `unavailable`.

## Background pictures (layout / screen setting)

Background is a **screen setting**, not a placeable catalog module. Configure it in Admin → **Layout** → **Screen settings** → **Background** (picture picker with drag-and-drop upload/download + opacity slider).

Runtime still uses `modules/Wallpaper/` under the hood. Each screen stores a `background` object:

| Field           | Meaning                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------- |
| `enabled`       | Show wallpaper on this screen                                                                   |
| `source`        | `local:Wallpapers` (folder), `local:Wallpapers/file.jpg`, `/media/…`, `local:/abs/path`, or URL |
| `opacity`       | Layer opacity 0–1 (admin range slider)                                                          |
| `size`          | CSS `object-fit` (`cover` / `contain` / `fill`)                                                 |
| `filter`        | CSS filter (default dims for readable overlays)                                                 |
| `slideInterval` | Folder slideshow interval in ms                                                                 |

Orientation follows the screen (portrait → vertical, landscape → horizontal). Legacy layout blocks with `plugin: "wallpaper"` are migrated into `screen.background` on load/save.

## Loader note

Module names resolve from `modules/<Name>/`. Legacy config entries of the form `default/<Name>` are normalized to `<Name>` so existing layouts keep working after the flatten.
