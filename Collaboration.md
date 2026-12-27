# Collaboration

How people work together on **this** repository (MyMagicMirror). The longer contributor guide is [CONTRIBUTING.md](CONTRIBUTING.md).

## Pull requests

- Branch from `develop`.
- Open the pull request against `develop`.
- Run `npm run test:unit`, `npm run test:layout`, and `python3 kiosk/test_mm_viewer.py -v` before asking for review. Run lint when the change needs it.
- Merge only when the bar in [CONTRIBUTING.md](CONTRIBUTING.md) is met. While GitHub Actions still produces no repository workflow runs, a missing Actions check is not a failure. After those jobs run, those workflows are part of the merge bar, together with SonarCloud Quality Gate and GitGuardian on the pull request.
- Do not commit `config/config.js`, `data/layouts/active.json`, or API keys.
- Do not open product pull requests against `master`.

## Issues

GitHub Issues are disabled on this repository. Pull requests are welcome. Do not file GitHub issues here.

This is a self-hosted display. Maintainers do not take remote access to home machines. Regional transit and other third-party APIs need the operator’s own keys.

Touch is not implemented.

## Releases

Releases are annotated tags on `develop` (`v0.2.x`). `package.json` `version` should match the tag. The newest tag today is `v0.2.8`. The next tag is cut the same way.

`master` is still old MagicMirror 2.32. It is not the live product. Do not merge `develop` onto `master`. `scripts/release-to-master.sh` is disabled until `master` is this product.

How to cut a tag: [CONTRIBUTING.md](CONTRIBUTING.md#how-tags-are-cut). Prove a new tag on a live kiosk with the worktree procedure in [kiosk/README.md](kiosk/README.md).
