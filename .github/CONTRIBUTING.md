# Contributing to MyMagicMirror

Thanks for contributing to MyMagicMirror.

The full guide is [CONTRIBUTING.md](../CONTRIBUTING.md) at the repository root.

## Short path

1. Check out `develop` (operators pin an annotated `v0.2.x` tag).
2. Node.js ≥ 22.18, then `npm ci`.
3. Copy `config/config.js.sample` to `config/config.js`.
4. `npm run server` — wall at `http://localhost:8080/`, admin at `/admin/`.
5. Before a pull request: `npm run test:unit`, `npm run test:layout`, and `python3 kiosk/test_mm_viewer.py -v`.
6. Open the pull request against `develop`.

`master` is old MagicMirror 2.32 and is not the live product. Do not target `master` for product work.

Runtime is Node `serveronly`. There is no Electron app wrapper.

Do not commit API keys or `data/layouts/active.json`.
