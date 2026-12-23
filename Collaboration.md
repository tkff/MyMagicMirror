# Collaboration

How people work together on **this** repository (MyMagicMirror). The longer contributor guide is [CONTRIBUTING.md](CONTRIBUTING.md).

## Pull requests

- Branch from `develop`.
- Open the pull request against `develop`.
- Run `npm run test:unit`, `npm run test:layout`, and `python3 kiosk/test_mm_viewer.py -v` before asking for review.
- Keep CI green (lint, unit tests, layout manager checks, kiosk viewer tests).
- Do not commit `config/config.js`, `data/layouts/active.json`, or API keys.
- Do not open product pull requests against `master`.

## Issues

Issues and pull requests are welcome.

This is a self-hosted display. Maintainers do not take remote access to home machines. Regional transit and other third-party APIs need the operator’s own keys.

Touch is not implemented.

## Releases

Releases are annotated tags on `develop` (`v0.2.x`). `package.json` `version` should match the tag.

`master` is still old MagicMirror 2.32. It is not the live product. Do not merge `develop` onto `master`. `scripts/release-to-master.sh` is disabled until `master` is this product.

How to cut a tag: [CONTRIBUTING.md](CONTRIBUTING.md#how-tags-are-cut).
